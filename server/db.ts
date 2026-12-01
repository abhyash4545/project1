import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function openDatabase(targetPath: string): DatabaseSync {
  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const instance = new DatabaseSync(targetPath);
  if (targetPath !== ':memory:') {
    instance.exec('PRAGMA journal_mode = WAL;');
  }
  instance.exec('PRAGMA foreign_keys = ON;');
  return instance;
}

const initialDbPath =
  process.env.SAMADHAN_DB_PATH?.trim() || path.resolve(process.cwd(), 'data', 'samadhan.db');

export let db: DatabaseSync = openDatabase(initialDbPath);

export function configureDatabase(customPath: string): void {
  try {
    db.close();
  } catch {
    // Ignore if already closed
  }
  db = openDatabase(customPath);
  initSchema();
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('psmd_admin', 'dept_nodal', 'district_officer', 'analyst')),
      department TEXT NOT NULL,
      district TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS root_cause_clusters (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      category TEXT NOT NULL,
      primary_district TEXT NOT NULL,
      affected_blocks TEXT NOT NULL,
      root_cause_summary_en TEXT NOT NULL,
      root_cause_summary_hi TEXT NOT NULL,
      evidence_signals TEXT NOT NULL,
      recommended_sop TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('critical', 'elevated', 'moderate')),
      status TEXT NOT NULL CHECK(status IN ('active', 'monitoring', 'resolved')),
      review_status TEXT NOT NULL CHECK(review_status IN ('pending', 'accepted', 'refined', 'rejected')),
      grievance_count INTEGER NOT NULL DEFAULT 0,
      repeat_rate_pct REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grievances (
      id TEXT PRIMARY KEY,
      external_ref TEXT NOT NULL,
      department TEXT NOT NULL,
      category TEXT NOT NULL,
      subcategory TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      language TEXT NOT NULL CHECK(language IN ('hi', 'en', 'mixed')),
      redacted_text TEXT NOT NULL,
      pii_redacted_count INTEGER NOT NULL DEFAULT 0,
      audio_consent_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('open', 'in_progress', 'closed', 'reopened')),
      reopen_count INTEGER NOT NULL DEFAULT 0,
      is_repeat_location INTEGER NOT NULL DEFAULT 0,
      duplicate_group_id TEXT,
      resolution_quality_flag TEXT NOT NULL,
      cluster_id TEXT REFERENCES root_cause_clusters(id) ON DELETE SET NULL,
      filed_at TEXT NOT NULL,
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS interventions (
      id TEXT PRIMARY KEY,
      cluster_id TEXT NOT NULL REFERENCES root_cause_clusters(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      action_plan TEXT NOT NULL,
      department TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('planned', 'in_progress', 'completed', 'verified')),
      due_date TEXT NOT NULL,
      baseline_repeat_rate REAL NOT NULL,
      current_repeat_rate REAL NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trend_alerts (
      id TEXT PRIMARY KEY,
      cluster_id TEXT REFERENCES root_cause_clusters(id) ON DELETE SET NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      title TEXT NOT NULL,
      spike_pct INTEGER NOT NULL,
      window_days INTEGER NOT NULL DEFAULT 14,
      status TEXT NOT NULL CHECK(status IN ('open', 'acknowledged', 'resolved')),
      detected_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS officer_feedback (
      id TEXT PRIMARY KEY,
      cluster_id TEXT NOT NULL REFERENCES root_cause_clusters(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      officer_name TEXT NOT NULL,
      verdict TEXT NOT NULL CHECK(verdict IN ('accepted', 'refined', 'rejected')),
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      model_name TEXT,
      summary TEXT NOT NULL,
      guardrail_passed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS citizen_grievances (
      id TEXT PRIMARY KEY,
      tracking_id TEXT UNIQUE NOT NULL,
      masked_citizen_name TEXT NOT NULL,
      masked_mobile TEXT NOT NULL,
      district TEXT NOT NULL,
      department TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT,
      duration_text TEXT,
      location_details TEXT NOT NULL,
      geo_lat REAL,
      geo_lng REAL,
      geo_accuracy REAL,
      redacted_description TEXT NOT NULL,
      pii_redacted_count INTEGER NOT NULL DEFAULT 0,
      urgency TEXT NOT NULL CHECK(urgency IN ('low', 'medium', 'high', 'critical')),
      status TEXT NOT NULL CHECK(status IN ('Submitted', 'In Progress', 'Pending Review', 'Resolved')),
      ai_department TEXT NOT NULL,
      ai_category TEXT NOT NULL,
      ai_summary_en TEXT NOT NULL,
      ai_summary_hi TEXT NOT NULL,
      suggested_authority TEXT NOT NULL,
      duplicate_flag INTEGER NOT NULL DEFAULT 0,
      model_name TEXT NOT NULL,
      attachment_name TEXT,
      attachment_mime TEXT,
      source_channel TEXT NOT NULL DEFAULT 'web_form',
      root_cause_cluster_id TEXT,
      root_cause_note TEXT,
      timeline_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_grievances_district_block ON grievances(district, block, filed_at);
    CREATE INDEX IF NOT EXISTS idx_grievances_cluster ON grievances(cluster_id);
    CREATE INDEX IF NOT EXISTS idx_clusters_district_status ON root_cause_clusters(primary_district, status);
    CREATE INDEX IF NOT EXISTS idx_interventions_status ON interventions(status, district);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_citizen_tracking ON citizen_grievances(tracking_id);
    CREATE INDEX IF NOT EXISTS idx_citizen_district_created ON citizen_grievances(district, created_at DESC);
  `);

  // Idempotent migration for pre-existing local SQLite databases
  const existingCols = new Set(
    (db.prepare('PRAGMA table_info(citizen_grievances)').all() as Array<{ name: string }>).map(
      (col) => col.name,
    ),
  );
  const migrations: Array<[string, string]> = [
    ['title', 'ALTER TABLE citizen_grievances ADD COLUMN title TEXT'],
    ['duration_text', 'ALTER TABLE citizen_grievances ADD COLUMN duration_text TEXT'],
    ['geo_lat', 'ALTER TABLE citizen_grievances ADD COLUMN geo_lat REAL'],
    ['geo_lng', 'ALTER TABLE citizen_grievances ADD COLUMN geo_lng REAL'],
    ['geo_accuracy', 'ALTER TABLE citizen_grievances ADD COLUMN geo_accuracy REAL'],
    ['source_channel', "ALTER TABLE citizen_grievances ADD COLUMN source_channel TEXT NOT NULL DEFAULT 'web_form'"],
    ['root_cause_cluster_id', 'ALTER TABLE citizen_grievances ADD COLUMN root_cause_cluster_id TEXT'],
    ['root_cause_note', 'ALTER TABLE citizen_grievances ADD COLUMN root_cause_note TEXT'],
  ];
  for (const [colName, ddl] of migrations) {
    if (!existingCols.has(colName)) {
      db.exec(ddl);
    }
  }
}

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
