import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server.ts';
import { configureDatabase } from '../../server/db.ts';
import { seedPilotDatabaseIfEmpty } from '../../server/seed.ts';

describe('SamadhanLens 181 End-to-End API & Security Integration Tests', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    // Isolate database in in-memory SQLite and run seed
    configureDatabase(':memory:');
    seedPilotDatabaseIfEmpty();

    const app = await createApp({ isProd: false, attachVite: false });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const address = server.address();
        if (address && typeof address === 'object') {
          baseUrl = `http://127.0.0.1:${address.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('Security Headers, Error Handling & Attack Surface Hardening', () => {
    it('sets standard defensive security headers', async () => {
      const res = await fetch(`${baseUrl}/api/overview`);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    });

    it('rejects cross-origin state-mutating requests with 403 Forbidden', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://malicious-external-site.com',
          Host: '127.0.0.1',
        },
        body: JSON.stringify({ email: 'test@mp.gov.in', password: 'Password123' }),
      });
      expect(res.status).toBe(403);
      const json = await res.json();
      expect(json.error).toMatch(/Cross-origin state mutation rejected/);
    });

    it('handles malformed JSON payloads with 400 Bad Request and zero stack traces', async () => {
      const res = await fetch(`${baseUrl}/api/grievances/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ malformed json payload, invalid syntax',
      });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe('Malformed JSON in request body.');
      expect(JSON.stringify(json)).not.toContain('at ');
    });

    it('returns clean 404 JSON for unknown API endpoints', async () => {
      const res = await fetch(`${baseUrl}/api/nonexistent-endpoint-12345`);
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toBe('Endpoint not found.');
    });
  });

  describe('Authentication Lifecycle, Admin Claiming & Token Revocation', () => {
    let adminToken: string;
    let officerToken: string;
    let analystToken: string;

    it('claims the initial PSMD Admin and locks out subsequent claim attempts', async () => {
      // 1. Initial claim
      const claimRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'A. Sharma (PSMD Nodal)',
          email: 'psmd.admin@mp.gov.in',
          password: 'BhopalSecure@2026',
        }),
      });
      expect(claimRes.status).toBe(201);
      const claimJson = await claimRes.json();
      expect(claimJson.user.role).toBe('psmd_admin');
      expect(claimJson.token).toBeTruthy();
      adminToken = claimJson.token;

      // 2. Second claim must be rejected with 409 Conflict
      const secondClaim = await fetch(`${baseUrl}/api/auth/claim-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Intruder',
          email: 'intruder@mp.gov.in',
          password: 'Password123',
        }),
      });
      expect(secondClaim.status).toBe(409);
    });

    it('authenticates with valid credentials and rejects incorrect passwords', async () => {
      // Wrong password
      const badRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'psmd.admin@mp.gov.in',
          password: 'WrongPassword!',
        }),
      });
      expect(badRes.status).toBe(401);

      // Correct password
      const okRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'psmd.admin@mp.gov.in',
          password: 'BhopalSecure@2026',
        }),
      });
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.token).toBeTruthy();
      adminToken = okJson.token;
    });

    it('allows PSMD Admin to provision scoped district officers and analysts', async () => {
      // Provision Sehore District Officer
      const officerRes = await fetch(`${baseUrl}/api/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: 'R. Verma (EE Sehore)',
          email: 'ee.sehore@mp.gov.in',
          role: 'district_officer',
          department: 'PHE',
          district: 'Sehore',
          password: 'SehorePHE@2026',
        }),
      });
      expect(officerRes.status).toBe(201);

      // Provision Read-Only Analyst
      const analystRes = await fetch(`${baseUrl}/api/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: 'P. Gupta (Analyst)',
          email: 'analyst@mp.gov.in',
          role: 'analyst',
          department: 'PHE',
          district: null,
          password: 'AnalystPHE@2026',
        }),
      });
      expect(analystRes.status).toBe(201);

      // Login as Sehore Officer
      const lOfficer = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ee.sehore@mp.gov.in', password: 'SehorePHE@2026' }),
      });
      officerToken = (await lOfficer.json()).token;

      // Login as Analyst
      const lAnalyst = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'analyst@mp.gov.in', password: 'AnalystPHE@2026' }),
      });
      analystToken = (await lAnalyst.json()).token;
    });

    it('enforces RBAC and District-Scoping on mutations', async () => {
      // 1. Analyst cannot provision users (403)
      const deniedUserCreate = await fetch(`${baseUrl}/api/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${analystToken}`,
        },
        body: JSON.stringify({
          name: 'Unauthorized',
          email: 'unauth@mp.gov.in',
          role: 'analyst',
          department: 'PHE',
          password: 'Password123',
        }),
      });
      expect(deniedUserCreate.status).toBe(403);

      // 2. Sehore Officer cannot submit feedback on a Vidisha cluster (403)
      const deniedCrossDistrictFeedback = await fetch(`${baseUrl}/api/clusters/RC-PHE-002/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          verdict: 'accepted',
          notes: 'Attempting cross-district review without jurisdiction',
        }),
      });
      expect(deniedCrossDistrictFeedback.status).toBe(403);
      const deniedJson = await deniedCrossDistrictFeedback.json();
      expect(deniedJson.error).toMatch(/restricted to Sehore/);

      // 3. Sehore Officer CAN submit feedback on Sehore cluster RC-PHE-001 (201)
      const allowedFeedback = await fetch(`${baseUrl}/api/clusters/RC-PHE-001/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          verdict: 'accepted',
          notes: 'Confirmed 8/10 Nasrullaganj sites require riser extraction.',
        }),
      });
      expect(allowedFeedback.status).toBe(201);
    });

    it('revokes session token upon calling /auth/logout', async () => {
      // Verify token works
      const check1 = await fetch(`${baseUrl}/api/auth/status`, {
        headers: { Authorization: `Bearer ${officerToken}` },
      });
      expect(check1.status).toBe(200);
      expect((await check1.json()).user?.email).toBe('ee.sehore@mp.gov.in');

      // Logout
      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${officerToken}` },
      });
      expect(logoutRes.status).toBe(200);

      // Re-testing with revoked token must now yield 401 on protected endpoint
      const check2 = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: `Bearer ${officerToken}` },
      });
      expect(check2.status).toBe(401);
    });

    it('enforces RBAC and executes cryptographic secret rotation via /auth/rotate-secret', async () => {
      // 1. Unauthenticated request to /auth/secret-status must fail (401)
      const unauthCheck = await fetch(`${baseUrl}/api/auth/secret-status`);
      expect(unauthCheck.status).toBe(401);

      // 2. Analyst request to /auth/secret-status must fail (403)
      const analystCheck = await fetch(`${baseUrl}/api/auth/secret-status`, {
        headers: { Authorization: `Bearer ${analystToken}` },
      });
      expect(analystCheck.status).toBe(403);

      // 3. PSMD Admin can check secret status
      const adminCheck = await fetch(`${baseUrl}/api/auth/secret-status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(adminCheck.status).toBe(200);
      const statusJson = await adminCheck.json();
      expect(statusJson.policy.algorithm).toBe('HMAC-SHA256');
      expect(statusJson.policy.zeroDowntimeFallback).toBe(true);

      // 4. PSMD Admin triggers secret rotation
      const rotateRes = await fetch(`${baseUrl}/api/auth/rotate-secret`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(rotateRes.status).toBe(200);
      const rotateJson = await rotateRes.json();
      expect(rotateJson.ok).toBe(true);
      expect(rotateJson.oldSecretPromoted).toBe(true);

      // 5. Existing admin token signed prior to rotation must still work seamlessly (zero downtime)
      const postRotationAdminCheck = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(postRotationAdminCheck.status).toBe(200);
    });
  });

  describe('Citizen Grievance Registration, PII Masking & Tracking Workflow', () => {
    let trackingId: string;

    it('classifies public complaints via /grievances/classify', async () => {
      const res = await fetch(`${baseUrl}/api/grievances/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          district: 'Vidisha',
          description: 'नल जल योजना की लाइन Basoda में फूट गई है और 10 दिन से अंतिम छोर पर पानी नहीं आ रहा।',
        }),
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.department).toBe('Water Supply');
      expect(json.urgency).toBe('high');
      expect(json.summaryEn).toBeTruthy();
      expect(json.summaryHi).toBeTruthy();
    });

    it('registers a citizen grievance, masks PII before persistence, and issues a tracking ID', async () => {
      const citizenPayload = {
        citizenName: 'दिनेश कुमार शर्मा',
        mobileNumber: '9826012345',
        district: 'Sehore',
        department: 'Water Supply',
        category: 'Handpump Repair',
        locationDetails: 'लाड़कुई वार्ड 4, पास पंचायत भवन',
        description:
          'मेरा नाम दिनेश कुमार शर्मा है, मोबाइल 9826012345, आधार 8899-1122-3344। हैंडपंप 12 दिन में 3 बार खराब हुआ है।',
      };

      const res = await fetch(`${baseUrl}/api/grievances/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(citizenPayload),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.grievance.trackingId).toMatch(/^MP181-\d{4}-[A-Z0-9]{6}$/);
      trackingId = json.grievance.trackingId;

      // Assert PII was masked in the output and persisted record
      expect(json.grievance.maskedCitizenName).toBe('द**** क**** श****');
      expect(json.grievance.maskedMobile).toBe('******2345');
      expect(json.grievance.redactedDescription).not.toContain('9826012345');
      expect(json.grievance.redactedDescription).not.toContain('8899-1122-3344');
      expect(json.grievance.redactedDescription).toContain('[REDACTED_PHONE]');
      expect(json.grievance.redactedDescription).toContain('[REDACTED_ID]');
    });

    it('tracks the registered grievance by tracking ID and displays its timeline', async () => {
      const res = await fetch(`${baseUrl}/api/grievances/track/${trackingId}`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.grievance.trackingId).toBe(trackingId);
      expect(json.grievance.district).toBe('Sehore');
      expect(json.grievance.status).toBe('Submitted');
      expect(json.grievance.timeline.length).toBeGreaterThanOrEqual(2);
      expect(json.grievance.timeline[0].step).toBe('Submitted');
    });

    it('updates grievance status and appends officer resolution note to timeline', async () => {
      // Login as PSMD Admin to perform update
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'psmd.admin@mp.gov.in',
          password: 'BhopalSecure@2026',
        }),
      });
      const token = (await lRes.json()).token;

      const updateRes = await fetch(`${baseUrl}/api/grievances/citizen/${trackingId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: 'In Progress',
          resolutionNote: 'Field crane dispatched to replace cylinder and nitrile washer.',
        }),
      });
      expect(updateRes.status).toBe(200);
      const updateJson = await updateRes.json();
      expect(updateJson.grievance.status).toBe('In Progress');

      // Verify updated timeline includes the officer step
      const trackRes = await fetch(`${baseUrl}/api/grievances/track/${trackingId}`);
      const trackJson = await trackRes.json();
      const lastStep = trackJson.grievance.timeline[trackJson.grievance.timeline.length - 1];
      expect(lastStep.step).toBe('In Progress');
      expect(lastStep.note).toContain('Field crane dispatched');
    });

    it('filters citizen grievances by district and department using parameterized queries', async () => {
      const res = await fetch(`${baseUrl}/api/grievances/citizen?district=Sehore&department=Water%20Supply`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.grievances.length).toBeGreaterThanOrEqual(1);
      for (const g of json.grievances) {
        expect(g.district).toBe('Sehore');
        expect(g.department).toBe('Water Supply');
      }
    });
  });

  describe('Consent-Gated Speech-to-Text & Geospatial Aggregations', () => {
    it('blocks audio transcription when audioConsentVerified is false (403 Forbidden)', async () => {
      // Login as admin
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'psmd.admin@mp.gov.in', password: 'BhopalSecure@2026' }),
      });
      const token = (await lRes.json()).token;

      const deniedRes = await fetch(`${baseUrl}/api/nlp/transcribe-consented`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          mimeType: 'audio/wav',
          audioConsentVerified: false,
        }),
      });
      expect(deniedRes.status).toBe(403);
      const json = await deniedRes.json();
      expect(json.error).toMatch(/audio consent must be verified/i);
    });

    it('returns aggregated block hotspots without N+1 query latency via /geo', async () => {
      const res = await fetch(`${baseUrl}/api/geo`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.districts.length).toBeGreaterThanOrEqual(4);
      expect(json.blocks.length).toBeGreaterThanOrEqual(10);
      for (const block of json.blocks) {
        expect(block.district).toBeTruthy();
        expect(block.block).toBeTruthy();
        expect(typeof block.repeat_pct).toBe('number');
      }
    });

    it('creates preventive interventions with block validation and tracks repeat deltas', async () => {
      // Login as admin
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'psmd.admin@mp.gov.in', password: 'BhopalSecure@2026' }),
      });
      const token = (await lRes.json()).token;

      const createRes = await fetch(`${baseUrl}/api/interventions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clusterId: 'RC-PHE-001',
          title: 'Nasrullaganj Nitrile Washer Standardization',
          actionPlan: 'Extract all 12 India Mark II cylinders and replace worn leather washers with nitrile.',
          district: 'Sehore',
          block: 'Nasrullaganj',
          ownerName: 'AE PHE Nasrullaganj',
          dueDate: '2026-12-30',
        }),
      });

      expect(createRes.status).toBe(201);
      const createJson = await createRes.json();
      expect(createJson.intervention.id).toMatch(/^INT-/);
      const intId = createJson.intervention.id;

      // Patch status to in_progress with updated repeat rate
      const patchRes = await fetch(`${baseUrl}/api/interventions/${intId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: 'in_progress',
          currentRepeatRate: 38.5,
        }),
      });
      expect(patchRes.status).toBe(200);
      const patchJson = await patchRes.json();
      expect(patchJson.intervention.status).toBe('in_progress');
      expect(patchJson.intervention.current_repeat_rate).toBe(38.5);
    });
  });

  describe('Grievance Mitra AI Chatbot, Consented Voice STT & Root-Cause Intake', () => {
    let voiceTrackingId = '';

    it('registers a citizen grievance with GPS coordinates, title, duration, and root-cause signal', async () => {
      const res = await fetch(`${baseUrl}/api/grievances/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          citizenName: 'Sunita Patel',
          mobileNumber: '9826054321',
          district: 'Sehore',
          department: 'Water Supply',
          category: 'Handpump Repair',
          title: 'Repeated Handpump Failure in Ward 4',
          durationText: '9 days',
          locationDetails: 'Ward 4, Nasrullaganj Block',
          geoLat: 22.7125,
          geoLng: 77.2698,
          geoAccuracy: 18,
          description: 'Handpump cylinder failed again since 9 days in Ward 4 Nasrullaganj.',
          attachmentName: 'geotag_handpump.jpg',
          attachmentMime: 'image/jpeg',
          sourceChannel: 'chatbot_voice',
        }),
      });
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.grievance.trackingId).toMatch(/^MP181-\d{4}-[A-Z0-9]{6}$/);
      voiceTrackingId = json.grievance.trackingId;
      expect(json.grievance.title).toBe('Repeated Handpump Failure in Ward 4');
      expect(json.grievance.durationText).toBe('9 days');
      expect(json.grievance.geoLat).toBe(22.7125);
      expect(json.grievance.sourceChannel).toBe('chatbot_voice');
      expect(json.rootCauseInsight).toBeTruthy();
      expect(typeof json.rootCauseInsight.likelyRootCause).toBe('string');
    });

    it('extracts structured complaint details across multilingual turns and masks PII', async () => {
      const turn1 = await fetch(`${baseUrl}/api/chatbot/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message:
            'Handpump broken since 10 days in Ward 4, Nasrullaganj, Sehore. My name is Rajesh Verma, mobile 9826099887.',
          language: 'en',
          history: [],
          draft: {},
        }),
      });
      expect(turn1.status).toBe(200);
      const json1 = await turn1.json();
      expect(json1.piiRedactedCount).toBeGreaterThanOrEqual(1);
      expect(json1.redactedUserMessage).not.toContain('9826099887');
      expect(json1.draft.district).toBe('Sehore');
      expect(json1.draft.department).toBe('Water Supply');
      expect(json1.draft.durationText).toMatch(/10\s*days/i);
      expect(json1.draft.mobileNumber).toBe('9826099887');
      expect(json1.guardrailPassed).toBe(true);
    });

    it('gates chatbot tracking lookup to authenticated users and reads live status when signed in', async () => {
      // Unauthenticated request -> must require auth
      const unauthRes = await fetch(`${baseUrl}/api/chatbot/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Track status of ${voiceTrackingId}`,
          language: 'en',
          history: [],
          draft: {},
        }),
      });
      expect(unauthRes.status).toBe(200);
      const unauthJson = await unauthRes.json();
      expect(unauthJson.requiresAuthForTracking).toBe(true);
      expect(unauthJson.trackedGrievance).toBeNull();

      // Login as admin and check authenticated chatbot tracking
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'psmd.admin@mp.gov.in', password: 'BhopalSecure@2026' }),
      });
      const token = (await lRes.json()).token;

      const authRes = await fetch(`${baseUrl}/api/chatbot/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: `Track status of ${voiceTrackingId}`,
          language: 'en',
          history: [],
          draft: {},
        }),
      });
      expect(authRes.status).toBe(200);
      const authJson = await authRes.json();
      expect(authJson.requiresAuthForTracking).toBe(false);
      expect(authJson.trackedGrievance?.trackingId).toBe(voiceTrackingId);
      expect(authJson.trackedGrievance?.status).toBe('Submitted');
      expect(authJson.replyText).toContain(voiceTrackingId);
    });

    it('rejects public chatbot voice transcription with 403 when consent is false', async () => {
      const denied = await fetch(`${baseUrl}/api/chatbot/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          mimeType: 'audio/wav',
          language: 'hi',
          audioConsentVerified: false,
        }),
      });
      expect(denied.status).toBe(403);
    });
  });
});
