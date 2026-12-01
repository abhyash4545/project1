import crypto from 'node:crypto';
import express, { type Response } from 'express';
import { z } from 'zod';
import {
  attachUserIfPresent,
  constantTimeEqualsSecret,
  getSecretRotationStatus,
  hashPassword,
  requireAuth,
  requireRole,
  revokeSessionToken,
  rotateSessionSecret,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
  type SessionUser,
  type UserRole,
} from './auth.ts';
import { db, runInTransaction } from './db.ts';
import {
  isValidMpDistrict,
  MP_55_DISTRICTS,
  MP_DEPARTMENTS,
} from './mpCatalog.ts';
import {
  analyzeGrievanceWithGemini,
  analyzeRootCauseForCitizenGrievance,
  classifyCitizenGrievanceWithGemini,
  converseWithGrievanceMitra,
  detectNearDuplicates,
  synthesizeClusterBriefWithGemini,
  synthesizeSpeechWithGemini,
  transcribeConsentedAudioWithGemini,
  transcribePublicVoiceWithGemini,
} from './nlp.ts';
import { redactGrievancePii } from './pii.ts';

export const apiRouter = express.Router();

apiRouter.use(attachUserIfPresent);

const VALID_DISTRICTS = ['Sehore', 'Vidisha', 'Raisen', 'Bhopal Rural'] as const;

const DISTRICT_BLOCKS: Record<string, string[]> = {
  Sehore: ['Nasrullaganj', 'Ichhawar', 'Ashta', 'Budhni'],
  Vidisha: ['Basoda', 'Sironj', 'Gyaraspur', 'Kurwai'],
  Raisen: ['Goharganj', 'Bareli', 'Begamganj', 'Udaipura'],
  'Bhopal Rural': ['Berasia', 'Phanda'],
};

// Sliding-window rate limiters for AI and authentication endpoints
const aiRateLimitMap = new Map<string, number[]>();
const authRateLimitMap = new Map<string, number[]>();

function checkSlidingLimit(map: Map<string, number[]>, ip: string, maxRequests: number, windowMs = 60_000): boolean {
  const now = Date.now();
  if (map.size > 1000) {
    for (const [key, timestamps] of map.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        map.delete(key);
      } else {
        map.set(key, fresh);
      }
    }
  }
  const recent = (map.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    map.set(ip, recent);
    return false;
  }
  recent.push(now);
  map.set(ip, recent);
  return true;
}

function checkAiRateLimit(ip: string): boolean {
  return checkSlidingLimit(aiRateLimitMap, ip, 15);
}

function checkAuthRateLimit(ip: string): boolean {
  return checkSlidingLimit(authRateLimitMap, ip, 12);
}

function writeAuditLog(params: {
  eventType: string;
  actor: string;
  modelName?: string | null;
  summary: string;
  guardrailPassed?: boolean;
}): void {
  const id = `AUD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(
    `INSERT INTO audit_logs (id, event_type, actor, model_name, summary, guardrail_passed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    params.eventType,
    params.actor,
    params.modelName ?? null,
    params.summary,
    params.guardrailPassed === false ? 0 : 1,
    new Date().toISOString(),
  );
}

function handleZodError(res: Response, err: z.ZodError): void {
  res.status(400).json({
    error: 'Invalid request payload',
    details: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`),
  });
}

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, pilotDepartment: 'PHE (Rural Water Supply)', districts: VALID_DISTRICTS });
});

// --- AUTH & GOVERNANCE ---

apiRouter.get('/auth/status', (req: AuthenticatedRequest, res) => {
  const adminRow = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'psmd_admin'")
    .get() as { cnt: number };
  const passcodeConfigured = Boolean(
    process.env.PILOT_ADMIN_PASSCODE && process.env.PILOT_ADMIN_PASSCODE.trim().length > 0,
  );
  res.json({
    adminClaimed: adminRow.cnt > 0,
    passcodeConfigured,
    user: req.user ?? null,
  });
});

const claimAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
});

apiRouter.post('/auth/claim-admin', (req, res) => {
  if (!checkAuthRateLimit(req.ip || 'unknown')) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
    return;
  }
  const parsed = claimAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  const passcodeConfigured = Boolean(
    process.env.PILOT_ADMIN_PASSCODE && process.env.PILOT_ADMIN_PASSCODE.trim().length > 0,
  );
  if (passcodeConfigured) {
    res.status(403).json({
      error: 'PILOT_ADMIN_PASSCODE is configured on the server; sign in with the configured passcode.',
    });
    return;
  }

  const { name, email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  try {
    const createdUser = runInTransaction((): SessionUser => {
      const existingAdmin = db
        .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'psmd_admin'")
        .get() as { cnt: number };
      if (existingAdmin.cnt > 0) {
        throw new Error('ADMIN_ALREADY_CLAIMED');
      }

      const id = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const passwordHash = hashPassword(password);
      db.prepare(
        `INSERT INTO users (id, email, name, role, department, district, password_hash, created_at)
         VALUES (?, ?, ?, 'psmd_admin', 'PSMD / CM Helpline 181', NULL, ?, ?)`,
      ).run(id, normalizedEmail, name, passwordHash, new Date().toISOString());

      writeAuditLog({
        eventType: 'auth_event',
        actor: normalizedEmail,
        summary: 'Initial PSMD Pilot Admin account claimed via one-time setup.',
      });

      return {
        id,
        email: normalizedEmail,
        name,
        role: 'psmd_admin',
        department: 'PSMD / CM Helpline 181',
        district: null,
      };
    });

    const token = signSessionToken(createdUser);
    res.status(201).json({ token, user: createdUser });
  } catch (err) {
    if (err instanceof Error && err.message === 'ADMIN_ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Pilot Admin account has already been claimed. Please sign in.' });
      return;
    }
    res.status(500).json({ error: 'Failed to claim admin account.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
});

apiRouter.post('/auth/login', (req, res) => {
  if (!checkAuthRateLimit(req.ip || 'unknown')) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const envPasscode = process.env.PILOT_ADMIN_PASSCODE?.trim();

  // Optional env passcode sign-in restricted strictly to PSMD Admin accounts (constant-time comparison)
  if (envPasscode && envPasscode.length > 0 && constantTimeEqualsSecret(parsed.data.password, envPasscode)) {
    let existing = db
      .prepare('SELECT id, email, name, role, department, district FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | {
          id: string;
          email: string;
          name: string;
          role: UserRole;
          department: string;
          district: string | null;
        }
      | undefined;

    if (existing && existing.role !== 'psmd_admin') {
      res.status(403).json({ error: 'Pilot passcode sign-in is restricted to PSMD Admin accounts.' });
      return;
    }

    if (!existing) {
      const existingAdmin = db
        .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'psmd_admin'")
        .get() as { cnt: number };
      if (existingAdmin.cnt > 0) {
        res.status(401).json({ error: 'Use your registered PSMD Admin email address with the pilot passcode.' });
        return;
      }
      const id = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const randomHash = hashPassword(crypto.randomBytes(24).toString('hex'));
      db.prepare(
        `INSERT INTO users (id, email, name, role, department, district, password_hash, created_at)
         VALUES (?, ?, ?, 'psmd_admin', 'PSMD / CM Helpline 181', NULL, ?, ?)`,
      ).run(id, normalizedEmail, 'PSMD Nodal Admin', randomHash, new Date().toISOString());
      existing = {
        id,
        email: normalizedEmail,
        name: 'PSMD Nodal Admin',
        role: 'psmd_admin',
        department: 'PSMD / CM Helpline 181',
        district: null,
      };
    }

    const token = signSessionToken(existing);
    writeAuditLog({
      eventType: 'auth_event',
      actor: normalizedEmail,
      summary: 'Officer signed in using configured server passcode.',
    });
    res.json({ token, user: existing });
    return;
  }

  const row = db
    .prepare(
      'SELECT id, email, name, role, department, district, password_hash FROM users WHERE email = ?',
    )
    .get(normalizedEmail) as
    | {
        id: string;
        email: string;
        name: string;
        role: UserRole;
        department: string;
        district: string | null;
        password_hash: string;
      }
    | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid officer email or password.' });
    return;
  }

  const user: SessionUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    department: row.department,
    district: row.district ?? null,
  };
  const token = signSessionToken(user);

  writeAuditLog({
    eventType: 'auth_event',
    actor: user.email,
    summary: `Officer signed in (${user.role}).`,
  });

  res.json({ token, user });
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  department: z.string().trim().min(2).max(80).optional(),
});

// Self-registration always assigns least-privilege read-only analyst role
apiRouter.post('/auth/register', (req, res) => {
  if (!checkAuthRateLimit(req.ip || 'unknown')) {
    res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const id = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const passwordHash = hashPassword(parsed.data.password);
  const department = parsed.data.department || 'PHE (Rural Water Supply)';
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, name, role, department, district, password_hash, created_at)
     VALUES (?, ?, ?, 'analyst', ?, NULL, ?, ?)`,
  ).run(id, normalizedEmail, parsed.data.name, department, passwordHash, createdAt);

  const user: SessionUser = {
    id,
    email: normalizedEmail,
    name: parsed.data.name,
    role: 'analyst',
    department,
    district: null,
  };
  const token = signSessionToken(user);

  writeAuditLog({
    eventType: 'auth_event',
    actor: normalizedEmail,
    summary: 'New pilot viewer account registered with least-privilege analyst role.',
  });

  res.status(201).json({ token, user });
});

apiRouter.post('/auth/logout', (req: AuthenticatedRequest, res) => {
  if (req.authToken) {
    revokeSessionToken(req.authToken);
  }
  if (req.user) {
    writeAuditLog({
      eventType: 'auth_event',
      actor: req.user.email,
      summary: `Officer signed out (${req.user.role}).`,
    });
  }
  res.json({ ok: true });
});

apiRouter.get('/auth/secret-status', requireAuth, requireRole(['psmd_admin']), (_req, res) => {
  res.json({
    status: getSecretRotationStatus(),
    policy: {
      algorithm: 'HMAC-SHA256',
      recommendedRotationIntervalDays: 90,
      zeroDowntimeFallback: true,
      tokenTtlHours: 12,
    },
  });
});

apiRouter.post('/auth/rotate-secret', requireAuth, requireRole(['psmd_admin']), (req: AuthenticatedRequest, res) => {
  const result = rotateSessionSecret();
  writeAuditLog({
    eventType: 'auth_event',
    actor: req.user?.email || 'psmd_admin',
    summary: 'Session signing secret rotated with zero-downtime grace period. Active key renewed.',
  });
  res.json({
    ok: true,
    message:
      'Session secret rotated successfully. Existing active tokens remain valid under previous key during rotation grace period.',
    ...result,
  });
});

apiRouter.get('/users', requireAuth, requireRole(['psmd_admin']), (_req, res) => {
  const users = db
    .prepare(
      'SELECT id, email, name, role, department, district, created_at FROM users ORDER BY created_at DESC',
    )
    .all();
  res.json({ users });
});

const createUserSchema = z.object({
  email: z.string().trim().email().max(120),
  name: z.string().trim().min(2).max(80),
  role: z.enum(['psmd_admin', 'dept_nodal', 'district_officer', 'analyst']),
  department: z.string().trim().min(2).max(80),
  district: z.enum(VALID_DISTRICTS).nullable().optional(),
  password: z.string().min(8).max(128),
});

apiRouter.post('/users', requireAuth, requireRole(['psmd_admin']), (req: AuthenticatedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  const { email, name, role, department, district, password } = parsed.data;
  if (role === 'district_officer' && !district) {
    res.status(400).json({ error: 'District must be assigned for a District Officer role.' });
    return;
  }

  const normalizedEmail = email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    res.status(409).json({ error: 'An officer account with this email already exists.' });
    return;
  }

  const id = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const passwordHash = hashPassword(password);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, name, role, department, district, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, normalizedEmail, name, role, department, district ?? null, passwordHash, createdAt);

  writeAuditLog({
    eventType: 'auth_event',
    actor: req.user?.email ?? 'psmd_admin',
    summary: `Provisioned pilot officer account ${normalizedEmail} with role ${role}.`,
  });

  res.status(201).json({
    user: { id, email: normalizedEmail, name, role, department, district: district ?? null, created_at: createdAt },
  });
});

// --- ANALYTICS READ ENDPOINTS ---

apiRouter.get('/overview', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district : null;

  const grievanceStats = (
    district
      ? db
          .prepare(
            `SELECT
               COUNT(*) as total,
               SUM(CASE WHEN reopen_count > 0 OR is_repeat_location = 1 THEN 1 ELSE 0 END) as repeat_count,
               SUM(CASE WHEN reopen_count > 0 THEN 1 ELSE 0 END) as reopened_count,
               SUM(CASE WHEN duplicate_group_id IS NOT NULL THEN 1 ELSE 0 END) as duplicate_linked,
               SUM(pii_redacted_count) as pii_masked
             FROM grievances WHERE district = ?`,
          )
          .get(district)
      : db
          .prepare(
            `SELECT
               COUNT(*) as total,
               SUM(CASE WHEN reopen_count > 0 OR is_repeat_location = 1 THEN 1 ELSE 0 END) as repeat_count,
               SUM(CASE WHEN reopen_count > 0 THEN 1 ELSE 0 END) as reopened_count,
               SUM(CASE WHEN duplicate_group_id IS NOT NULL THEN 1 ELSE 0 END) as duplicate_linked,
               SUM(pii_redacted_count) as pii_masked
             FROM grievances`,
          )
          .get()
  ) as {
    total: number;
    repeat_count: number;
    reopened_count: number;
    duplicate_linked: number;
    pii_masked: number;
  };

  const clusterStats = (
    district
      ? db
          .prepare(
            `SELECT
               COUNT(*) as total_clusters,
               SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_clusters,
               SUM(CASE WHEN review_status IN ('accepted','refined') THEN 1 ELSE 0 END) as reviewed_positive,
               SUM(CASE WHEN review_status != 'pending' THEN 1 ELSE 0 END) as total_reviewed
             FROM root_cause_clusters WHERE primary_district = ?`,
          )
          .get(district)
      : db
          .prepare(
            `SELECT
               COUNT(*) as total_clusters,
               SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_clusters,
               SUM(CASE WHEN review_status IN ('accepted','refined') THEN 1 ELSE 0 END) as reviewed_positive,
               SUM(CASE WHEN review_status != 'pending' THEN 1 ELSE 0 END) as total_reviewed
             FROM root_cause_clusters`,
          )
          .get()
  ) as {
    total_clusters: number;
    active_clusters: number;
    reviewed_positive: number;
    total_reviewed: number;
  };

  const interventionStats = (
    district
      ? db
          .prepare(
            `SELECT
               COUNT(*) as total,
               SUM(CASE WHEN status IN ('completed','verified') THEN 1 ELSE 0 END) as closed_count,
               AVG(baseline_repeat_rate - current_repeat_rate) as avg_drop
             FROM interventions WHERE district = ?`,
          )
          .get(district)
      : db
          .prepare(
            `SELECT
               COUNT(*) as total,
               SUM(CASE WHEN status IN ('completed','verified') THEN 1 ELSE 0 END) as closed_count,
               AVG(baseline_repeat_rate - current_repeat_rate) as avg_drop
             FROM interventions`,
          )
          .get()
  ) as {
    total: number;
    closed_count: number;
    avg_drop: number | null;
  };

  const openAlerts = (
    district
      ? db
          .prepare("SELECT COUNT(*) as cnt FROM trend_alerts WHERE status != 'resolved' AND district = ?")
          .get(district)
      : db.prepare("SELECT COUNT(*) as cnt FROM trend_alerts WHERE status != 'resolved'").get()
  ) as { cnt: number };

  // Build 12-week series dynamically from grievances
  const allGrievances = (
    district
      ? db.prepare('SELECT filed_at, reopen_count, is_repeat_location FROM grievances WHERE district = ?').all(district)
      : db.prepare('SELECT filed_at, reopen_count, is_repeat_location FROM grievances').all()
  ) as Array<{ filed_at: string; reopen_count: number; is_repeat_location: number }>;

  const now = Date.now();
  const weeklyTrend = Array.from({ length: 12 }, (_, idx) => {
    const weekNumber = idx + 1;
    const weeksAgoStart = 12 - idx;
    const startMs = now - weeksAgoStart * 7 * 86400 * 1000;
    const endMs = now - (weeksAgoStart - 1) * 7 * 86400 * 1000;

    let total = 0;
    let repeats = 0;
    for (const g of allGrievances) {
      const t = Date.parse(g.filed_at);
      if (t >= startMs && t < endMs) {
        total += 1;
        if (g.reopen_count > 0 || g.is_repeat_location === 1) {
          repeats += 1;
        }
      }
    }

    return {
      weekLabel: `W${weekNumber}`,
      total,
      repeats,
      repeatPct: total > 0 ? Math.round((repeats / total) * 100) : 0,
    };
  });

  const topClusters = (
    district
      ? db
          .prepare(
            `SELECT * FROM root_cause_clusters
             WHERE primary_district = ?
             ORDER BY repeat_rate_pct DESC, grievance_count DESC LIMIT 5`,
          )
          .all(district)
      : db
          .prepare(
            `SELECT * FROM root_cause_clusters
             ORDER BY repeat_rate_pct DESC, grievance_count DESC LIMIT 5`,
          )
          .all()
  ).map(formatClusterRow);

  const recentAlerts = district
    ? db
        .prepare('SELECT * FROM trend_alerts WHERE district = ? ORDER BY detected_at DESC LIMIT 5')
        .all(district)
    : db.prepare('SELECT * FROM trend_alerts ORDER BY detected_at DESC LIMIT 5').all();

  const totalGrievances = grievanceStats.total || 0;
  const repeatRatePct =
    totalGrievances > 0 ? Number(((grievanceStats.repeat_count / totalGrievances) * 100).toFixed(1)) : 0;
  const acceptanceRatePct =
    clusterStats.total_reviewed > 0
      ? Number(((clusterStats.reviewed_positive / clusterStats.total_reviewed) * 100).toFixed(1))
      : 0;
  const actionClosurePct =
    interventionStats.total > 0
      ? Number(((interventionStats.closed_count / interventionStats.total) * 100).toFixed(1))
      : 0;

  res.json({
    pilotContext: {
      department: 'Public Health Engineering (PHE) — Rural Water Supply',
      mode: 'Shadow-Mode Trial (De-identified 12-Week Calibration)',
      baselineNotice:
        'Historical state-level CM Helpline 181 baselines are pending formal departmental extract; metrics below reflect the 4-district pilot calibration dataset.',
    },
    kpis: {
      totalGrievances,
      repeatRatePct,
      reopenedCount: grievanceStats.reopened_count || 0,
      activeClusters: clusterStats.active_clusters || 0,
      openAlerts: openAlerts.cnt || 0,
      actionClosurePct,
      avgRepeatDropPct: interventionStats.avg_drop ? Number(interventionStats.avg_drop.toFixed(1)) : 0,
      acceptanceRatePct,
      piiMaskedCount: grievanceStats.pii_masked || 0,
    },
    weeklyTrend,
    topClusters,
    recentAlerts,
  });
});

function safeJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function formatClusterRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    department: row.department,
    category: row.category,
    primary_district: row.primary_district,
    affected_blocks: safeJsonStringArray(row.affected_blocks),
    root_cause_summary_en: row.root_cause_summary_en,
    root_cause_summary_hi: row.root_cause_summary_hi,
    evidence_signals: safeJsonStringArray(row.evidence_signals),
    recommended_sop: row.recommended_sop,
    severity: row.severity,
    status: row.status,
    review_status: row.review_status,
    grievance_count: row.grievance_count,
    repeat_rate_pct: row.repeat_rate_pct,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

apiRouter.get('/clusters', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district.trim() : null;
  const severity = typeof req.query.severity === 'string' && req.query.severity !== 'ALL' ? req.query.severity.trim() : null;
  const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status.trim() : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let sql = 'SELECT * FROM root_cause_clusters WHERE 1=1';
  const params: Array<string> = [];

  if (district) {
    sql += ' AND primary_district = ?';
    params.push(district);
  }
  if (severity) {
    sql += ' AND severity = ?';
    params.push(severity);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (q) {
    const likePattern = `%${q}%`;
    sql += ' AND (LOWER(id) LIKE ? OR LOWER(title) LIKE ? OR LOWER(category) LIKE ? OR LOWER(root_cause_summary_en) LIKE ? OR LOWER(root_cause_summary_hi) LIKE ?)';
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  sql += ' ORDER BY repeat_rate_pct DESC, grievance_count DESC';

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ clusters: rows.map(formatClusterRow) });
});

apiRouter.get('/clusters/:id', (req, res) => {
  const row = db
    .prepare('SELECT * FROM root_cause_clusters WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Root-cause cluster not found.' });
    return;
  }

  const grievances = db
    .prepare(
      `SELECT id, external_ref, category, subcategory, district, block, language,
              redacted_text, pii_redacted_count, audio_consent_verified, status,
              reopen_count, is_repeat_location, duplicate_group_id,
              resolution_quality_flag, filed_at, closed_at
       FROM grievances
       WHERE cluster_id = ?
       ORDER BY filed_at DESC`,
    )
    .all(req.params.id);

  const feedback = db
    .prepare(
      `SELECT id, cluster_id, officer_name, verdict, notes, created_at
       FROM officer_feedback
       WHERE cluster_id = ?
       ORDER BY created_at DESC`,
    )
    .all(req.params.id);

  const interventions = db
    .prepare(
      `SELECT * FROM interventions
       WHERE cluster_id = ?
       ORDER BY created_at DESC`,
    )
    .all(req.params.id);

  res.json({
    cluster: formatClusterRow(row),
    grievances,
    feedback,
    interventions,
  });
});

apiRouter.get('/geo', (req, res) => {
  const selectedDistrict =
    typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district : null;

  const blockRows = (
    selectedDistrict
      ? db
          .prepare(
            `SELECT
               district,
               block,
               COUNT(*) as total_grievances,
               SUM(CASE WHEN reopen_count > 0 OR is_repeat_location = 1 THEN 1 ELSE 0 END) as repeat_grievances,
               SUM(reopen_count) as total_reopens,
               SUM(CASE WHEN resolution_quality_flag = 'cross_dept_dependency' THEN 1 ELSE 0 END) as cross_dept_count,
               SUM(CASE WHEN resolution_quality_flag = 'premature_closure_risk' THEN 1 ELSE 0 END) as premature_closure_count
             FROM grievances
             WHERE district = ?
             GROUP BY district, block
             ORDER BY repeat_grievances DESC, total_grievances DESC`,
          )
          .all(selectedDistrict)
      : db
          .prepare(
            `SELECT
               district,
               block,
               COUNT(*) as total_grievances,
               SUM(CASE WHEN reopen_count > 0 OR is_repeat_location = 1 THEN 1 ELSE 0 END) as repeat_grievances,
               SUM(reopen_count) as total_reopens,
               SUM(CASE WHEN resolution_quality_flag = 'cross_dept_dependency' THEN 1 ELSE 0 END) as cross_dept_count,
               SUM(CASE WHEN resolution_quality_flag = 'premature_closure_risk' THEN 1 ELSE 0 END) as premature_closure_count
             FROM grievances
             GROUP BY district, block
             ORDER BY repeat_grievances DESC, total_grievances DESC`,
          )
          .all()
  ) as Array<{
    district: string;
    block: string;
    total_grievances: number;
    repeat_grievances: number;
    total_reopens: number;
    cross_dept_count: number;
    premature_closure_count: number;
  }>;

  // Single batched query eliminates per-block N+1 lookups
  const clusterCauseSql = selectedDistrict
    ? `SELECT g.district, g.block, rc.id, rc.title, COUNT(*) as cnt
       FROM grievances g
       JOIN root_cause_clusters rc ON g.cluster_id = rc.id
       WHERE g.district = ?
       GROUP BY g.district, g.block, rc.id
       ORDER BY cnt DESC`
    : `SELECT g.district, g.block, rc.id, rc.title, COUNT(*) as cnt
       FROM grievances g
       JOIN root_cause_clusters rc ON g.cluster_id = rc.id
       GROUP BY g.district, g.block, rc.id
       ORDER BY cnt DESC`;

  const clusterCauseRows = (
    selectedDistrict ? db.prepare(clusterCauseSql).all(selectedDistrict) : db.prepare(clusterCauseSql).all()
  ) as Array<{ district: string; block: string; id: string; title: string; cnt: number }>;

  const topCauseByBlock = new Map<string, { id: string; title: string }>();
  for (const row of clusterCauseRows) {
    const key = `${row.district}::${row.block}`;
    if (!topCauseByBlock.has(key)) {
      topCauseByBlock.set(key, { id: row.id, title: row.title });
    }
  }

  const enrichedBlocks = blockRows.map((b) => {
    const topCause = topCauseByBlock.get(`${b.district}::${b.block}`);
    const repeatPct =
      b.total_grievances > 0 ? Number(((b.repeat_grievances / b.total_grievances) * 100).toFixed(1)) : 0;
    return {
      ...b,
      repeat_pct: repeatPct,
      top_cluster_id: topCause?.id ?? null,
      top_cluster_title: topCause?.title ?? 'Unclustered',
    };
  });

  const districtSummary = VALID_DISTRICTS.map((d) => {
    const dBlocks = enrichedBlocks.filter((b) => b.district === d);
    const total = dBlocks.reduce((acc, b) => acc + b.total_grievances, 0);
    const repeats = dBlocks.reduce((acc, b) => acc + b.repeat_grievances, 0);
    return {
      district: d,
      total_grievances: total,
      repeat_grievances: repeats,
      repeat_pct: total > 0 ? Number(((repeats / total) * 100).toFixed(1)) : 0,
      block_count: DISTRICT_BLOCKS[d]?.length ?? dBlocks.length,
    };
  });

  res.json({
    districts: districtSummary,
    blocks: enrichedBlocks,
    districtBlocksCatalog: DISTRICT_BLOCKS,
  });
});

apiRouter.get('/alerts', (req, res) => {
  const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status.trim() : null;
  const district = typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district.trim() : null;

  let sql = 'SELECT * FROM trend_alerts WHERE 1=1';
  const params: string[] = [];
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (district) {
    sql += ' AND district = ?';
    params.push(district);
  }
  sql += ' ORDER BY detected_at DESC';

  const alerts = db.prepare(sql).all(...params);
  res.json({ alerts });
});

apiRouter.get('/interventions', (req, res) => {
  const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status.trim() : null;
  const district = typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district.trim() : null;

  let sql = `SELECT i.*, rc.title as cluster_title
             FROM interventions i
             LEFT JOIN root_cause_clusters rc ON i.cluster_id = rc.id
             WHERE 1=1`;
  const params: string[] = [];
  if (status) {
    sql += ' AND i.status = ?';
    params.push(status);
  }
  if (district) {
    sql += ' AND i.district = ?';
    params.push(district);
  }
  sql += ' ORDER BY i.updated_at DESC';

  const filtered = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const total = filtered.length;
  const closed = filtered.filter((r) => r.status === 'completed' || r.status === 'verified').length;
  const closureRatePct = total > 0 ? Number(((closed / total) * 100).toFixed(1)) : 0;

  res.json({
    interventions: filtered,
    summary: {
      total,
      closed,
      closureRatePct,
    },
  });
});

apiRouter.get('/grievances', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district : null;
  const clusterId = typeof req.query.clusterId === 'string' ? req.query.clusterId : null;
  const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
  const rawOffset = Number.parseInt(String(req.query.offset ?? '0'), 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(rawLimit, 100)) : 50;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

  let sql = `SELECT id, external_ref, department, category, subcategory, district, block,
                    language, redacted_text, pii_redacted_count, audio_consent_verified,
                    status, reopen_count, is_repeat_location, duplicate_group_id,
                    resolution_quality_flag, cluster_id, filed_at, closed_at
             FROM grievances WHERE 1=1`;
  const params: Array<string | number> = [];

  if (district) {
    sql += ' AND district = ?';
    params.push(district);
  }
  if (clusterId) {
    sql += ' AND cluster_id = ?';
    params.push(clusterId);
  }

  sql += ' ORDER BY filed_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const grievances = db.prepare(sql).all(...params);
  res.json({ grievances });
});

apiRouter.get(
  '/audit-logs',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req, res) => {
    const eventType =
      typeof req.query.eventType === 'string' && req.query.eventType !== 'ALL' ? req.query.eventType : null;
    const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(rawLimit, 150)) : 50;

    const rows = eventType
      ? db
          .prepare('SELECT * FROM audit_logs WHERE event_type = ? ORDER BY created_at DESC LIMIT ?')
          .all(eventType, limit)
      : db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);

    res.json({ logs: rows });
  },
);

// --- OFFICER WORKFLOW MUTATIONS ---

const feedbackSchema = z.object({
  verdict: z.enum(['accepted', 'refined', 'rejected']),
  notes: z.string().trim().min(5).max(800),
  updatedSummaryEn: z.string().trim().max(800).optional(),
});

apiRouter.post(
  '/clusters/:id/feedback',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req: AuthenticatedRequest, res) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const cluster = db
      .prepare('SELECT id, primary_district FROM root_cause_clusters WHERE id = ?')
      .get(req.params.id) as { id: string; primary_district: string } | undefined;

    if (!cluster) {
      res.status(404).json({ error: 'Root-cause cluster not found.' });
      return;
    }

    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== cluster.primary_district
    ) {
      res.status(403).json({
        error: `District Officer scope restricted to ${req.user.district}; cannot review ${cluster.primary_district} clusters.`,
      });
      return;
    }

    const { verdict, notes, updatedSummaryEn } = parsed.data;
    const now = new Date().toISOString();
    const fbId = `FB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    runInTransaction(() => {
      db.prepare(
        `INSERT INTO officer_feedback (id, cluster_id, user_id, officer_name, verdict, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(fbId, cluster.id, req.user!.id, `${req.user!.name} (${req.user!.role})`, verdict, notes, now);

      if (verdict === 'refined' && updatedSummaryEn && updatedSummaryEn.length >= 10) {
        db.prepare(
          `UPDATE root_cause_clusters
           SET review_status = ?, root_cause_summary_en = ?, updated_at = ?
           WHERE id = ?`,
        ).run(verdict, updatedSummaryEn, now, cluster.id);
      } else {
        db.prepare(
          `UPDATE root_cause_clusters
           SET review_status = ?, updated_at = ?
           WHERE id = ?`,
        ).run(verdict, now, cluster.id);
      }

      writeAuditLog({
        eventType: 'officer_feedback',
        actor: req.user!.email,
        summary: `Marked cluster ${cluster.id} as ${verdict}: ${notes.slice(0, 120)}`,
      });
    });

    res.status(201).json({ ok: true, feedbackId: fbId, reviewStatus: verdict });
  },
);

const alertPatchSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
});

apiRouter.patch(
  '/alerts/:id',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req: AuthenticatedRequest, res) => {
    const parsed = alertPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const alert = db
      .prepare('SELECT id, district FROM trend_alerts WHERE id = ?')
      .get(req.params.id) as { id: string; district: string } | undefined;
    if (!alert) {
      res.status(404).json({ error: 'Trend alert not found.' });
      return;
    }

    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== alert.district
    ) {
      res.status(403).json({ error: `Cannot update alerts outside ${req.user.district}.` });
      return;
    }

    db.prepare('UPDATE trend_alerts SET status = ? WHERE id = ?').run(parsed.data.status, alert.id);
    writeAuditLog({
      eventType: 'officer_feedback',
      actor: req.user!.email,
      summary: `Trend alert ${alert.id} updated to ${parsed.data.status}.`,
    });

    res.json({ ok: true, id: alert.id, status: parsed.data.status });
  },
);

const createInterventionSchema = z.object({
  clusterId: z.string().trim().min(3),
  title: z.string().trim().min(5).max(160),
  actionPlan: z.string().trim().min(10).max(1000),
  district: z.enum(VALID_DISTRICTS),
  block: z.string().trim().min(2).max(80),
  ownerName: z.string().trim().min(3).max(120),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
});

apiRouter.post(
  '/interventions',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req: AuthenticatedRequest, res) => {
    const parsed = createInterventionSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const data = parsed.data;
    const validBlocks = DISTRICT_BLOCKS[data.district] ?? [];
    if (!validBlocks.includes(data.block)) {
      res.status(400).json({ error: `Invalid block "${data.block}" for district ${data.district}.` });
      return;
    }
    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== data.district
    ) {
      res.status(403).json({
        error: `District Officer scope restricted to ${req.user.district}.`,
      });
      return;
    }

    const cluster = db
      .prepare('SELECT id, repeat_rate_pct FROM root_cause_clusters WHERE id = ?')
      .get(data.clusterId) as { id: string; repeat_rate_pct: number } | undefined;

    if (!cluster) {
      res.status(404).json({ error: 'Target root-cause cluster not found.' });
      return;
    }

    const id = `INT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO interventions (
        id, cluster_id, title, action_plan, department, district, block,
        owner_name, status, due_date, baseline_repeat_rate, current_repeat_rate,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'PHE', ?, ?, ?, 'planned', ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      cluster.id,
      data.title,
      data.actionPlan,
      data.district,
      data.block,
      data.ownerName,
      data.dueDate,
      cluster.repeat_rate_pct,
      cluster.repeat_rate_pct,
      req.user!.id,
      now,
      now,
    );

    writeAuditLog({
      eventType: 'intervention_update',
      actor: req.user!.email,
      summary: `Created preventive intervention ${id} for ${cluster.id} in ${data.district}/${data.block}.`,
    });

    const created = db.prepare('SELECT * FROM interventions WHERE id = ?').get(id);
    res.status(201).json({ ok: true, id, intervention: created });
  },
);

const patchInterventionSchema = z.object({
  status: z.enum(['planned', 'in_progress', 'completed', 'verified']),
  currentRepeatRate: z.number().min(0).max(100).optional(),
});

apiRouter.patch(
  '/interventions/:id',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req: AuthenticatedRequest, res) => {
    const parsed = patchInterventionSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const existing = db
      .prepare('SELECT * FROM interventions WHERE id = ?')
      .get(req.params.id) as { id: string; district: string; current_repeat_rate: number } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Intervention not found.' });
      return;
    }

    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== existing.district
    ) {
      res.status(403).json({ error: `Cannot update interventions outside ${req.user.district}.` });
      return;
    }

    const nextRate = parsed.data.currentRepeatRate ?? existing.current_repeat_rate;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE interventions
       SET status = ?, current_repeat_rate = ?, updated_at = ?
       WHERE id = ?`,
    ).run(parsed.data.status, nextRate, now, existing.id);

    writeAuditLog({
      eventType: 'intervention_update',
      actor: req.user!.email,
      summary: `Updated intervention ${existing.id} to status=${parsed.data.status}, current_repeat_rate=${nextRate}%.`,
    });

    const updated = db.prepare('SELECT * FROM interventions WHERE id = ?').get(existing.id);
    res.json({ ok: true, id: existing.id, status: parsed.data.status, currentRepeatRate: nextRate, intervention: updated });
  },
);

// --- SERVER-SIDE GEMINI NLP & CONSENT-GATED AUDIO ---

const analyzeGrievanceSchema = z.object({
  rawText: z.string().trim().min(10, 'Grievance text must be at least 10 characters.').max(3000),
  district: z.enum(VALID_DISTRICTS),
  block: z.string().trim().min(2).max(80),
  reopenCount: z.number().int().min(0).max(10).default(0),
  audioConsentVerified: z.boolean().default(false),
  saveToLedger: z.boolean().default(true),
});

apiRouter.post(
  '/nlp/analyze-grievance',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  async (req: AuthenticatedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAiRateLimit(clientIp)) {
      res.status(429).json({ error: 'AI analysis rate limit exceeded. Please wait a minute.' });
      return;
    }

    const parsed = analyzeGrievanceSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const { rawText, district, block, reopenCount, audioConsentVerified, saveToLedger } = parsed.data;
    const validBlocks = DISTRICT_BLOCKS[district] ?? [];
    if (!validBlocks.includes(block)) {
      res.status(400).json({ error: `Invalid block "${block}" for district ${district}.` });
      return;
    }
    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== district
    ) {
      res.status(403).json({
        error: `District Officer scope restricted to ${req.user.district}; cannot analyze grievances for ${district}.`,
      });
      return;
    }

    // 1. Deterministic PII Redaction before LLM or storage
    const pii = redactGrievancePii(rawText);

    // 2. Duplicate & Repeat-location check
    const duplicateMatch = detectNearDuplicates(pii.redactedText, district, block);

    try {
      // 3. Server-side Gemini 4 Hydrogen structured NLP
      const { analysis, modelName, guardrailPassed } = await analyzeGrievanceWithGemini({
        redactedText: pii.redactedText,
        district,
        block,
        reopenCount,
        duplicateMatch,
      });

      let savedGrievanceId: string | null = null;

      runInTransaction(() => {
        if (pii.redactionCount > 0) {
          writeAuditLog({
            eventType: 'pii_redaction',
            actor: req.user!.email,
            summary: `Masked ${pii.redactionCount} PII token(s) (${pii.redactedTypes.join(', ')}) prior to NLP inference.`,
          });
        }

        if (saveToLedger) {
          savedGrievanceId = `CM181-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
          const extRef = `181-MP-2026-${savedGrievanceId.slice(-6)}`;
          const now = new Date().toISOString();

          db.prepare(
            `INSERT INTO grievances (
              id, external_ref, department, category, subcategory, district, block,
              language, redacted_text, pii_redacted_count, audio_consent_verified,
              status, reopen_count, is_repeat_location, duplicate_group_id,
              resolution_quality_flag, cluster_id, filed_at, closed_at
            ) VALUES (?, ?, 'PHE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
          ).run(
            savedGrievanceId,
            extRef,
            analysis.category,
            analysis.subcategory,
            district,
            block,
            analysis.languageDetected,
            pii.redactedText,
            pii.redactionCount,
            audioConsentVerified ? 1 : 0,
            reopenCount > 0 ? 'reopened' : 'open',
            reopenCount,
            duplicateMatch.isRepeatLocation ? 1 : 0,
            duplicateMatch.duplicateGroupId,
            analysis.resolutionQualityFlag,
            analysis.matchedClusterId,
            now,
          );

          // Update cluster grievance_count and repeat_rate_pct
          const clusterStats = db
            .prepare(
              `SELECT
                 COUNT(*) as cnt,
                 SUM(CASE WHEN reopen_count > 0 OR is_repeat_location = 1 THEN 1 ELSE 0 END) as rep
               FROM grievances WHERE cluster_id = ?`,
            )
            .get(analysis.matchedClusterId) as { cnt: number; rep: number };

          const newRepeatRate =
            clusterStats.cnt > 0 ? Number(((clusterStats.rep / clusterStats.cnt) * 100).toFixed(1)) : 0;

          db.prepare(
            `UPDATE root_cause_clusters
             SET grievance_count = ?, repeat_rate_pct = ?, updated_at = ?
             WHERE id = ?`,
          ).run(clusterStats.cnt, newRepeatRate, now, analysis.matchedClusterId);
        }

        writeAuditLog({
          eventType: 'ai_inference',
          actor: req.user!.email,
          modelName,
          guardrailPassed,
          summary: `Analyzed bilingual grievance (${district}/${block}) -> mapped to ${analysis.matchedClusterId} [${analysis.resolutionQualityFlag}].`,
        });
      });

      res.json({
        redactedText: pii.redactedText,
        piiRedactedCount: pii.redactionCount,
        redactedTypes: pii.redactedTypes,
        duplicateMatch,
        analysis,
        modelName,
        guardrailPassed,
        savedGrievanceId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini NLP inference failed.';
      const statusCode = msg.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: msg });
    }
  },
);

const transcribeAudioSchema = z.object({
  audioBase64: z.string().min(16).max(6_000_000),
  mimeType: z.enum(['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg']),
  audioConsentVerified: z.boolean(),
});

apiRouter.post(
  '/nlp/transcribe-consented',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  async (req: AuthenticatedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAiRateLimit(clientIp)) {
      res.status(429).json({ error: 'Audio transcription rate limit exceeded. Please wait a minute.' });
      return;
    }

    const parsed = transcribeAudioSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    if (!parsed.data.audioConsentVerified) {
      res.status(403).json({
        error: 'Speech-to-text blocked: Citizen explicit audio consent must be verified prior to transcription.',
      });
      return;
    }

    try {
      const result = await transcribeConsentedAudioWithGemini({
        audioBase64: parsed.data.audioBase64,
        mimeType: parsed.data.mimeType,
      });

      writeAuditLog({
        eventType: 'ai_inference',
        actor: req.user!.email,
        modelName: result.modelName,
        summary: `Consented audio transcribed and scrubbed (${result.redactionCount} PII tokens masked).`,
      });

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Audio transcription failed.';
      res.status(502).json({ error: msg });
    }
  },
);

apiRouter.post(
  '/nlp/synthesize-cluster/:id',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  async (req: AuthenticatedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAiRateLimit(clientIp)) {
      res.status(429).json({ error: 'AI synthesis rate limit exceeded.' });
      return;
    }

    const clusterRow = db
      .prepare('SELECT id, primary_district FROM root_cause_clusters WHERE id = ?')
      .get(req.params.id) as { id: string; primary_district: string } | undefined;

    if (!clusterRow) {
      res.status(404).json({ error: 'Root-cause cluster not found.' });
      return;
    }

    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== clusterRow.primary_district
    ) {
      res.status(403).json({
        error: `District Officer scope restricted to ${req.user.district}; cannot re-synthesize ${clusterRow.primary_district} clusters.`,
      });
      return;
    }

    try {
      const result = await synthesizeClusterBriefWithGemini(req.params.id);
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE root_cause_clusters
         SET root_cause_summary_en = ?, root_cause_summary_hi = ?,
             recommended_sop = ?, evidence_signals = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        result.rootCauseSummaryEn,
        result.rootCauseSummaryHi,
        result.recommendedSop,
        JSON.stringify(result.evidenceSignals),
        now,
        req.params.id,
      );

      writeAuditLog({
        eventType: 'ai_inference',
        actor: req.user!.email,
        modelName: result.modelName,
        guardrailPassed: result.guardrailPassed,
        summary: `Re-synthesized explainable brief & preventive SOP for cluster ${req.params.id}.`,
      });

      res.json({ ok: true, ...result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cluster synthesis failed.';
      res.status(msg.includes('GEMINI_API_KEY') ? 503 : 502).json({ error: msg });
    }
  },
);

// --- MADHYA PRADESH 55-DISTRICT CITIZEN PORTAL & TRACKING ---

function maskCitizenName(rawName: string): string {
  return rawName
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((part) => {
      if (part.length <= 1) return '*';
      return `${part[0]}${'*'.repeat(Math.min(part.length - 1, 5))}`;
    })
    .join(' ');
}

function maskMobileNumber(rawMobile: string): string {
  const digits = rawMobile.replace(/\D/g, '');
  const last4 = digits.slice(-4);
  return `******${last4}`;
}

interface CitizenTimelineStep {
  step: string;
  timestamp: string;
  actor: string;
  note: string;
}

function formatCitizenRow(row: Record<string, unknown>) {
  let timeline: CitizenTimelineStep[] = [];
  try {
    timeline = JSON.parse(String(row.timeline_json ?? '[]')) as CitizenTimelineStep[];
  } catch {
    timeline = [];
  }
  return {
    id: String(row.id),
    trackingId: String(row.tracking_id),
    maskedCitizenName: String(row.masked_citizen_name),
    maskedMobile: String(row.masked_mobile),
    district: String(row.district),
    department: String(row.department),
    category: String(row.category),
    title: row.title ? String(row.title) : null,
    durationText: row.duration_text ? String(row.duration_text) : null,
    locationDetails: String(row.location_details),
    geoLat: typeof row.geo_lat === 'number' ? row.geo_lat : null,
    geoLng: typeof row.geo_lng === 'number' ? row.geo_lng : null,
    geoAccuracy: typeof row.geo_accuracy === 'number' ? row.geo_accuracy : null,
    redactedDescription: String(row.redacted_description),
    piiRedactedCount: Number(row.pii_redacted_count ?? 0),
    urgency: String(row.urgency) as 'low' | 'medium' | 'high' | 'critical',
    status: String(row.status) as 'Submitted' | 'In Progress' | 'Pending Review' | 'Resolved',
    aiDepartment: String(row.ai_department),
    aiCategory: String(row.ai_category),
    aiSummaryEn: String(row.ai_summary_en),
    aiSummaryHi: String(row.ai_summary_hi),
    suggestedAuthority: String(row.suggested_authority),
    possibleDuplicate: Boolean(row.duplicate_flag),
    modelName: String(row.model_name),
    attachmentName: row.attachment_name ? String(row.attachment_name) : null,
    attachmentMime: row.attachment_mime ? String(row.attachment_mime) : null,
    sourceChannel: row.source_channel ? String(row.source_channel) : 'web_form',
    rootCauseClusterId: row.root_cause_cluster_id ? String(row.root_cause_cluster_id) : null,
    rootCauseNote: row.root_cause_note ? String(row.root_cause_note) : null,
    timeline,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    advisoryDisclaimer: 'AI-generated advisory classification only — not an official government decision.',
  };
}

const citizenClassifySchema = z.object({
  district: z.string().trim().min(2).max(60),
  preferredDepartment: z.string().trim().max(80).optional(),
  locationDetails: z.string().trim().max(180).optional(),
  description: z.string().trim().min(12).max(2500),
});

apiRouter.post('/grievances/classify', async (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkAiRateLimit(clientIp)) {
    res.status(429).json({ error: 'Classification rate limit exceeded. Please wait a minute.' });
    return;
  }

  const parsed = citizenClassifySchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  if (!isValidMpDistrict(parsed.data.district)) {
    res.status(400).json({ error: 'Please select a valid Madhya Pradesh district from the 55-district catalog.' });
    return;
  }

  try {
    const result = await classifyCitizenGrievanceWithGemini({
      description: parsed.data.description,
      district: parsed.data.district,
      preferredDepartment: parsed.data.preferredDepartment,
      locationDetails: parsed.data.locationDetails,
    });

    res.json(result);
  } catch {
    res.status(500).json({ error: 'Unable to classify grievance at this time.' });
  }
});

const registerCitizenGrievanceSchema = z.object({
  citizenName: z.string().trim().min(2).max(80),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
  district: z.string().trim().min(2).max(60),
  department: z.enum(MP_DEPARTMENTS),
  category: z.string().trim().min(2).max(120),
  title: z.string().trim().max(140).optional(),
  durationText: z.string().trim().max(80).optional(),
  locationDetails: z.string().trim().min(3).max(200),
  geoLat: z.number().min(-90).max(90).optional(),
  geoLng: z.number().min(-180).max(180).optional(),
  geoAccuracy: z.number().min(0).max(50000).optional(),
  description: z.string().trim().min(12).max(2500),
  attachmentName: z.string().trim().max(120).optional(),
  attachmentMime: z
    .enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    .optional(),
  sourceChannel: z.enum(['web_form', 'chatbot_text', 'chatbot_voice']).optional(),
});

const citizenRegisterLimitMap = new Map<string, number[]>();

apiRouter.post('/grievances/register', async (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkSlidingLimit(citizenRegisterLimitMap, clientIp, 12)) {
    res.status(429).json({ error: 'Too many submissions from this session. Please wait a minute.' });
    return;
  }

  const parsed = registerCitizenGrievanceSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  if (!isValidMpDistrict(parsed.data.district)) {
    res.status(400).json({ error: 'Invalid Madhya Pradesh district selected.' });
    return;
  }

  try {
    const aiResult = await classifyCitizenGrievanceWithGemini({
      description: parsed.data.description,
      district: parsed.data.district,
      preferredDepartment: parsed.data.department,
      locationDetails: parsed.data.locationDetails,
    });

    const rootCauseInsight = analyzeRootCauseForCitizenGrievance({
      redactedDescription: aiResult.redactedDescription,
      district: parsed.data.district,
      department: parsed.data.department,
      geoLat: parsed.data.geoLat ?? null,
      geoLng: parsed.data.geoLng ?? null,
    });

    const now = new Date().toISOString();
    const id = `CG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const trackingSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const trackingId = `MP181-2026-${trackingSuffix}`;

    const maskedName = maskCitizenName(parsed.data.citizenName);
    const maskedMobile = maskMobileNumber(parsed.data.mobileNumber);
    const safeAttachmentName = parsed.data.attachmentName
      ? parsed.data.attachmentName.replace(/[^\w.\-\s()]/g, '_').slice(0, 100)
      : null;
    const safeTitle = parsed.data.title
      ? redactGrievancePii(parsed.data.title).redactedText.slice(0, 140)
      : null;
    const safeDuration = parsed.data.durationText
      ? redactGrievancePii(parsed.data.durationText).redactedText.slice(0, 80)
      : null;
    const sourceChannel = parsed.data.sourceChannel ?? 'web_form';

    const timeline: CitizenTimelineStep[] = [
      {
        step: 'Submitted',
        timestamp: now,
        actor:
          sourceChannel === 'chatbot_voice'
            ? 'Grievance Mitra AI Voice (PII Masked)'
            : sourceChannel === 'chatbot_text'
              ? 'Grievance Mitra AI Chat (PII Masked)'
              : 'Citizen Portal (PII Masked)',
        note: `Complaint registered for ${parsed.data.district} (${parsed.data.locationDetails}). Personal contact masked at ingestion.`,
      },
      {
        step: 'AI Advisory Triage',
        timestamp: now,
        actor: aiResult.modelName,
        note: `Advisory classification: ${aiResult.department} · Urgency: ${aiResult.urgency.toUpperCase()} · Suggested Desk: ${aiResult.suggestedAuthority}.`,
      },
    ];

    if (rootCauseInsight.recurringIssueDetected) {
      timeline.push({
        step: 'Root-Cause Intelligence Signal',
        timestamp: now,
        actor: 'Root-Cause Engine',
        note: `${rootCauseInsight.likelyRootCause} (${rootCauseInsight.geographicalProximityNote})`,
      });
    }

    db.prepare(
      `INSERT INTO citizen_grievances (
         id, tracking_id, masked_citizen_name, masked_mobile, district, department, category,
         title, duration_text, location_details, geo_lat, geo_lng, geo_accuracy,
         redacted_description, pii_redacted_count, urgency, status,
         ai_department, ai_category, ai_summary_en, ai_summary_hi, suggested_authority,
         duplicate_flag, model_name, attachment_name, attachment_mime, source_channel,
         root_cause_cluster_id, root_cause_note, timeline_json,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      trackingId,
      maskedName,
      maskedMobile,
      parsed.data.district,
      parsed.data.department,
      parsed.data.category,
      safeTitle,
      safeDuration,
      parsed.data.locationDetails,
      parsed.data.geoLat ?? null,
      parsed.data.geoLng ?? null,
      parsed.data.geoAccuracy ?? null,
      aiResult.redactedDescription,
      aiResult.piiRedactedCount,
      aiResult.urgency,
      aiResult.department,
      aiResult.category,
      aiResult.summaryEn,
      aiResult.summaryHi,
      aiResult.suggestedAuthority,
      aiResult.possibleDuplicate || rootCauseInsight.similarCount > 0 ? 1 : 0,
      aiResult.modelName,
      safeAttachmentName,
      parsed.data.attachmentMime ?? null,
      sourceChannel,
      rootCauseInsight.matchedClusterId,
      rootCauseInsight.likelyRootCause,
      JSON.stringify(timeline),
      now,
      now,
    );

    writeAuditLog({
      eventType: 'citizen_submission',
      actor: `citizen:${maskedMobile}`,
      modelName: aiResult.modelName,
      guardrailPassed: aiResult.guardrailPassed,
      summary: `Registered ${trackingId} via ${sourceChannel} for ${parsed.data.district} (${parsed.data.department})${rootCauseInsight.matchedClusterId ? ` · linked signal ${rootCauseInsight.matchedClusterId}` : ''}.`,
    });

    const savedRow = db
      .prepare('SELECT * FROM citizen_grievances WHERE tracking_id = ?')
      .get(trackingId) as Record<string, unknown>;

    res.status(201).json({
      grievance: formatCitizenRow(savedRow),
      classification: aiResult,
      rootCauseInsight,
    });
  } catch {
    res.status(500).json({ error: 'Unable to register citizen grievance at this time.' });
  }
});

apiRouter.get('/grievances/track/:trackingId', (req, res) => {
  const trackingId = req.params.trackingId.trim().toUpperCase();
  if (!trackingId || trackingId.length > 40) {
    res.status(400).json({ error: 'Invalid tracking ID format.' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM citizen_grievances WHERE tracking_id = ?')
    .get(trackingId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({
      error: `No live submission found for tracking ID "${trackingId}". Check the ID or inspect a Demo Tracking ID (e.g., CM181-DEMO-8401).`,
    });
    return;
  }

  res.json({ grievance: formatCitizenRow(row) });
});

apiRouter.get('/grievances/citizen', (req, res) => {
  const district =
    typeof req.query.district === 'string' && req.query.district !== 'ALL' ? req.query.district.trim() : null;
  const department =
    typeof req.query.department === 'string' && req.query.department !== 'ALL'
      ? req.query.department.trim()
      : null;

  let sql = 'SELECT * FROM citizen_grievances WHERE 1=1';
  const params: string[] = [];
  if (district) {
    sql += ' AND district = ?';
    params.push(district);
  }
  if (department) {
    sql += ' AND department = ?';
    params.push(department);
  }
  sql += ' ORDER BY created_at DESC LIMIT 60';

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  res.json({
    grievances: rows.map(formatCitizenRow),
    totalDistrictsSupported: MP_55_DISTRICTS.length,
    totalDepartmentsSupported: MP_DEPARTMENTS.length,
  });
});

const updateCitizenStatusSchema = z.object({
  status: z.enum(['Submitted', 'In Progress', 'Pending Review', 'Resolved']),
  resolutionNote: z.string().trim().min(4).max(500),
});

apiRouter.patch(
  '/grievances/citizen/:trackingId/status',
  requireAuth,
  requireRole(['psmd_admin', 'dept_nodal', 'district_officer']),
  (req: AuthenticatedRequest, res) => {
    const parsed = updateCitizenStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      handleZodError(res, parsed.error);
      return;
    }

    const trackingId = req.params.trackingId.trim().toUpperCase();
    const row = db
      .prepare('SELECT * FROM citizen_grievances WHERE tracking_id = ?')
      .get(trackingId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Citizen grievance tracking record not found.' });
      return;
    }

    if (
      req.user?.role === 'district_officer' &&
      req.user.district &&
      req.user.district !== String(row.district)
    ) {
      res.status(403).json({
        error: `District Officer scope restricted to ${req.user.district}; cannot update ${String(row.district)} grievances.`,
      });
      return;
    }

    const existing = formatCitizenRow(row);
    const now = new Date().toISOString();
    const safeNote = redactGrievancePii(parsed.data.resolutionNote).redactedText;

    const updatedTimeline: CitizenTimelineStep[] = [
      ...existing.timeline,
      {
        step: parsed.data.status,
        timestamp: now,
        actor: `${req.user!.name} (${req.user!.role})`,
        note: safeNote,
      },
    ];

    db.prepare(
      `UPDATE citizen_grievances
       SET status = ?, timeline_json = ?, updated_at = ?
       WHERE tracking_id = ?`,
    ).run(parsed.data.status, JSON.stringify(updatedTimeline), now, trackingId);

    writeAuditLog({
      eventType: 'status_update',
      actor: req.user!.email,
      summary: `Updated citizen grievance ${trackingId} (${existing.district}) to ${parsed.data.status}.`,
    });

    const refreshed = db
      .prepare('SELECT * FROM citizen_grievances WHERE tracking_id = ?')
      .get(trackingId) as Record<string, unknown>;

    res.json({ grievance: formatCitizenRow(refreshed) });
  },
);

// --- GRIEVANCE MITRA AI CHATBOT, VOICE STT & TTS ---

const chatbotMessageSchema = z.object({
  message: z.string().trim().min(1).max(1500),
  language: z.enum(['hi', 'en', 'hinglish']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1500),
      }),
    )
    .max(16)
    .default([]),
  draft: z
    .object({
      title: z.string().max(140).optional(),
      description: z.string().max(2500).optional(),
      department: z.string().max(100).optional(),
      category: z.string().max(120).optional(),
      district: z.string().max(60).optional(),
      locationDetails: z.string().max(200).optional(),
      durationText: z.string().max(80).optional(),
      urgency: z.enum(['low', 'medium', 'high', 'critical']).optional(),
      citizenName: z.string().max(80).optional(),
      mobileNumber: z.string().max(20).optional(),
      geoLat: z.number().min(-90).max(90).optional(),
      geoLng: z.number().min(-180).max(180).optional(),
      geoAccuracy: z.number().min(0).max(50000).optional(),
      attachmentName: z.string().max(120).optional(),
      attachmentMime: z
        .enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
        .optional(),
    })
    .default({}),
});

const chatbotLimitMap = new Map<string, number[]>();

apiRouter.post('/chatbot/message', async (req: AuthenticatedRequest, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkSlidingLimit(chatbotLimitMap, clientIp, 30)) {
    res.status(429).json({ error: 'Chatbot rate limit exceeded. Please wait a moment.' });
    return;
  }

  const parsed = chatbotMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  try {
    const result = await converseWithGrievanceMitra({
      message: parsed.data.message,
      language: parsed.data.language,
      history: parsed.data.history,
      draft: parsed.data.draft,
      authenticatedUser: req.user ?? null,
    });

    if (result.piiRedactedCount > 0) {
      writeAuditLog({
        eventType: 'pii_redaction',
        actor: req.user?.email ?? 'citizen:chatbot',
        modelName: result.modelName,
        guardrailPassed: result.guardrailPassed,
        summary: `Grievance Mitra AI scrubbed ${result.piiRedactedCount} PII token(s) prior to LLM processing.`,
      });
    }

    res.json(result);
  } catch {
    res.status(500).json({ error: 'Grievance Mitra AI could not process the message right now.' });
  }
});

const chatbotTranscribeSchema = z.object({
  audioBase64: z.string().min(16).max(6_000_000),
  mimeType: z.enum(['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg']),
  language: z.enum(['hi', 'en', 'hinglish']).default('en'),
  audioConsentVerified: z.boolean(),
});

apiRouter.post('/chatbot/transcribe', async (req: AuthenticatedRequest, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkAiRateLimit(clientIp)) {
    res.status(429).json({ error: 'Voice transcription rate limit exceeded. Please wait a minute.' });
    return;
  }

  const parsed = chatbotTranscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  if (!parsed.data.audioConsentVerified) {
    res.status(403).json({
      error: 'Speech-to-text blocked: Citizen explicit audio consent must be verified prior to transcription.',
    });
    return;
  }

  try {
    const result = await transcribePublicVoiceWithGemini({
      audioBase64: parsed.data.audioBase64,
      mimeType: parsed.data.mimeType,
      language: parsed.data.language,
    });

    writeAuditLog({
      eventType: 'ai_inference',
      actor: req.user?.email ?? 'citizen:voice',
      modelName: result.modelName,
      summary: `Consented citizen voice note transcribed (${result.redactionCount} PII tokens masked).`,
    });

    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Audio transcription failed.';
    res.status(msg.includes('GEMINI_API_KEY') ? 503 : 502).json({ error: msg });
  }
});

const chatbotTtsSchema = z.object({
  text: z.string().trim().min(1).max(1200),
  language: z.enum(['hi', 'en', 'hinglish']).default('en'),
});

apiRouter.post('/chatbot/tts', async (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkSlidingLimit(chatbotLimitMap, clientIp, 30)) {
    res.status(429).json({ error: 'Voice synthesis rate limit exceeded.' });
    return;
  }

  const parsed = chatbotTtsSchema.safeParse(req.body);
  if (!parsed.success) {
    handleZodError(res, parsed.error);
    return;
  }

  try {
    const result = await synthesizeSpeechWithGemini({
      text: parsed.data.text,
      language: parsed.data.language,
    });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Speech synthesis unavailable.';
    res.status(msg.includes('GEMINI_API_KEY') ? 503 : 502).json({ error: msg });
  }
});


