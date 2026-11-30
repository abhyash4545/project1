# API Specification (API.md): SamadhanLens 181

**Source of Truth:** `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`  
**Base URL:** `/api` (Same-origin Express router)

---

## 1. Conventions, Auth & Error Handling

- **Authentication:** `Authorization: Bearer <hmac_token>` header issued by `/api/auth/login` or `/api/auth/claim-admin`.
- **Validation:** All request bodies and query parameters validated via `zod`. Invalid payloads return `400 Bad Request` with `{ error: string, details?: string[] }`.
- **Authorization Errors:** Missing/invalid token returns `401 Unauthorized`; insufficient role or out-of-scope district returns `403 Forbidden`.
- **Rate Limiting:** AI inference endpoints (`/api/nlp/*`) enforce per-IP sliding-window throttling to prevent abuse.

---

## 2. Authentication & Governance Endpoints

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/status` | Public | Returns `{ initialized: boolean, user: SessionUser | null }` so UI knows whether first-run admin claim is needed. |
| `POST` | `/api/auth/claim-admin` | Public (one-time) | Claims initial `psmd_admin` account if 0 users exist. Atomically hashes password via `scrypt` and returns Bearer token. |
| `POST` | `/api/auth/login` | Public | Verifies email + password (or `PILOT_ADMIN_PASSCODE`) and issues HMAC Bearer token. |
| `GET` | `/api/users` | `psmd_admin` | Lists pilot officer accounts (without password hashes). |
| `POST` | `/api/users` | `psmd_admin` | Creates a new `dept_nodal`, `district_officer`, or `analyst` account. |

---

## 3. Analytics & Read Endpoints (De-Identified Pilot Data)

| Method | Endpoint | Query Params | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/overview` | `district?`, `weeks?` | KPI metrics, 12-week trend series, top clusters, open alerts, pilot success benchmarks. |
| `GET` | `/api/clusters` | `district?`, `severity?`, `status?`, `q?` | Filtered list of root-cause clusters with linked grievance counts & review status. |
| `GET` | `/api/clusters/:id` | — | Full cluster detail: bilingual summaries, evidence signals, linked redacted grievances, officer feedback history, linked interventions. |
| `GET` | `/api/geo` | `district?` | District & block-level repeat complaint counts, reopen rates, top root causes, and spatial map coordinates. |
| `GET` | `/api/alerts` | `status?`, `district?` | Emerging trend alerts sorted by detection date and spike %. |
| `GET` | `/api/interventions` | `district?`, `status?` | Preventive interventions list + computed action closure rate and repeat-rate delta. |
| `GET` | `/api/grievances` | `district?`, `clusterId?`, `limit?`, `offset?` | Paginated de-identified grievances (`max 100` per page). |
| `GET` | `/api/audit-logs` | `eventType?`, `limit?` | Chronological governance, PII redaction, and AI inference audit logs (`psmd_admin` / `dept_nodal` / `district_officer`). |

---

## 4. Mutation & Officer Workflow Endpoints

| Method | Endpoint | Auth | Request Body / Behavior |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/clusters/:id/feedback` | `district_officer`, `dept_nodal`, `psmd_admin` | `{ verdict: 'accepted'|'refined'|'rejected', notes: string, updatedSummary?: string }`. Updates cluster review status and logs audit trail. |
| `PATCH` | `/api/alerts/:id` | `district_officer`, `dept_nodal`, `psmd_admin` | `{ status: 'acknowledged'|'resolved' }`. Updates trend alert triage state. |
| `POST` | `/api/interventions` | `district_officer`, `dept_nodal`, `psmd_admin` | `{ clusterId, title, actionPlan, district, block, ownerName, dueDate }`. Enforces district ownership for `district_officer`. |
| `PATCH` | `/api/interventions/:id` | `district_officer`, `dept_nodal`, `psmd_admin` | `{ status, currentRepeatRate? }`. Updates intervention progress and logs audit entry. |

---

## 5. Server-Side Gemini NLP & Ingestion Endpoints

### `POST /api/nlp/analyze-grievance`
- **Auth:** `district_officer`, `dept_nodal`, `psmd_admin`
- **Request:**
  ```json
  {
    "rawText": "string (10..3000 chars)",
    "district": "Sehore | Vidisha | Raisen | Bhopal Rural",
    "block": "string",
    "languageHint": "hi | en | mixed",
    "audioConsentVerified": false,
    "reopenCount": 0,
    "saveToLedger": true
  }
  ```
- **Behavior:**
  1. Validates payload and enforces `audioConsentVerified` if audio transcript/clip is attached.
  2. Runs deterministic server-side PII redaction (`[REDACTED_PHONE]`, `[REDACTED_ID]`, `[REDACTED_NAME]`).
  3. Checks 30-day block-level duplicate/near-duplicate matches in SQLite.
  4. Calls `@google/genai` (`gemini-4-hydrogen`) with strict `responseSchema` and non-adverse-action system instructions.
  5. Optionally persists redacted grievance into `grievances`, updates cluster counts, and logs `pii_redaction` + `ai_inference` events in `audit_logs`.
- **Response:** `{ redactedText, piiRedactedCount, duplicateMatch, analysis: { category, subcategory, bilingualSummaryEn, bilingualSummaryHi, matchedClusterId, resolutionQualityFlag, evidenceSignals, advisorySop, guardrailNote }, savedGrievanceId? }`

### `POST /api/nlp/transcribe-consented`
- **Auth:** `district_officer`, `dept_nodal`, `psmd_admin`
- **Request:** `{ audioBase64: string, mimeType: string, audioConsentVerified: boolean }`
- **Behavior:** Rejects with `403` if `audioConsentVerified !== true`. Otherwise invokes `gemini-3.5-transcribe` server-side and immediately redacts PII from the transcript before returning it.

---

## 6. Required Environment Variables

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```
Optional: `SESSION_SECRET`, `PILOT_ADMIN_PASSCODE`. Never prefixed with `VITE_`.
