# System Architecture (ARCHITECTURE.md): SamadhanLens 181

**Source of Truth:** `PRD.md`, `DESIGN.md`

---

## 1. Recommended Tech Stack & Reasoning

| Layer | Choice | Reasoning |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS v4 | Fast SPA development, strong typing, clean tabular UI, minimal bundle overhead. |
| **Backend** | Node.js 22 + Express (`server.ts`) | Single unified server serving `/api/*` and Vite dev/prod static assets on port 3000 without CORS complexity or extra microservices. |
| **Database** | SQLite (`node:sqlite` `DatabaseSync`) | Zero-infrastructure relational persistence with ACID transactions, foreign keys, indexes, and parameterized SQL—ideal for single-department 4-district pilot without premature distributed DB complexity. |
| **AI / NLP** | `@google/genai` (`gemini-4-hydrogen`, `gemini-3.5-transcribe`) | Server-side bilingual Hindi/English/Hinglish root-cause classification, structured JSON extraction (`responseSchema`), and consent-gated audio transcription. |
| **Validation** | `zod` | Strict runtime schema validation for all API payloads and configuration. |

---

## 2. Frontend & Backend Architecture

- **Monolithic Full-Stack Entry (`server.ts`):**
  - Mounts JSON body parser (with size limits), security headers, and `/api/*` routes.
  - In development (`NODE_ENV !== 'production'`), mounts `vite.middlewares` so frontend + backend run seamlessly on port `3000`.
  - In production, serves compiled `dist/` assets with SPA fallback.
- **Client SPA (`src/`):**
  - Thin, typed API client (`src/lib/api.ts`) communicating with `/api/*` using `Authorization: Bearer <token>` held strictly in React state memory (never `localStorage`/`sessionStorage`).
  - Modular page views (`Overview`, `RootCauses`, `GeoHotspots`, `Interventions`, `Governance`) sharing reusable design-system components.

---

## 3. Data Flow (Grievance Intake & Root-Cause Pipeline)

```
[Raw Grievance Text / Consented Audio]
          │
          ▼ (POST /api/nlp/analyze-grievance)
[1. Consent & Input Validation (Zod)]
          │
          ▼
[2. Deterministic PII Redaction Engine] ──► (Logs redaction counts to audit_logs)
          │
          ▼
[3. Duplicate & Spatial Repeat Detector] (Token/trigram similarity + 30d block match)
          │
          ▼
[4. Server-Side Gemini API (gemini-4-hydrogen)] ──► (Structured JSON: taxonomy, cluster, evidence, advisory SOP)
          │
          ▼
[5. SQLite Persistence + Trend Alert Evaluator]
          │
          ▼
[6. Officer Review UI] ──► [Accept / Refine / Reject] ──► [Preventive Intervention Tracker]
```

---

## 4. Folder Structure

```text
/
├── server.ts                  # Express entrypoint + Vite middleware
├── server/
│   ├── db.ts                  # SQLite initialization, schema & indexes
│   ├── seed.ts                # 12-week MP PHE 4-district pilot dataset
│   ├── auth.ts                # scrypt password hashing, HMAC-SHA256 tokens, RBAC middleware
│   ├── pii.ts                 # Deterministic PII redaction & safety guardrail validator
│   ├── nlp.ts                 # Server-side @google/genai client & duplicate detection
│   └── routes.ts              # Modular /api/* Express router
├── src/
│   ├── App.tsx                # Top bar, auth context, view router
│   ├── types.ts               # Shared TypeScript interfaces
│   ├── lib/api.ts             # Typed fetch wrapper with in-memory Bearer token
│   ├── components/            # Reusable UI primitives & drawers
│   └── pages/                 # Overview, RootCauses, GeoHotspots, Interventions, Governance
└── data/
    └── samadhan.db            # Local SQLite database file (gitignored)
```

---

## 5. Database Interaction

- Uses `node:sqlite` (`DatabaseSync`) with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
- All queries use prepared statements (`db.prepare(...).get/all/run`) with bound parameters—zero string interpolation.
- Multi-step mutations (e.g., inserting a grievance + updating cluster counts + writing an audit log) execute inside explicit SQLite transactions (`BEGIN` / `COMMIT` / `ROLLBACK`).

---

## 6. Authentication & Authorization

- **Password Storage:** `crypto.scryptSync` with per-user 16-byte random salt and `crypto.timingSafeEqual` verification.
- **Session Tokens:** Stateless HMAC-SHA256 signed tokens containing `{ userId, role, email, exp }`, signed using `process.env.SESSION_SECRET` (with an ephemeral `crypto.randomBytes(32)` runtime fallback if unset).
- **First-Run Bootstrap:** If no users exist yet in SQLite and `PILOT_ADMIN_PASSCODE` is unset, `POST /api/auth/claim-admin` allows claiming the initial `psmd_admin` account once, locking itself atomically afterward.
- **Server-Side RBAC:** Express middleware `requireAuth` and `requireRole([...])` enforce role and district permissions on all mutations and sensitive reads.

---

## 7. API & AI Architecture

- **Server-Side AI Only:** `@google/genai` is imported and instantiated exclusively in `server/nlp.ts` using `process.env.GEMINI_API_KEY` and `User-Agent: aistudio-build`.
- **Structured Outputs:** Uses `responseMimeType: "application/json"` and strict `Type` schemas so Gemini outputs map reliably to taxonomy categories, root-cause explanations, and advisory SOPs.
- **Safety System Instruction:** Explicitly instructs the model to act purely as an advisory service-delivery root-cause analyst and forbids generating disciplinary recommendations or adverse judgments against individuals.
- **Resilience:** Retries transient upstream errors conservatively; surfaces clear error codes (`502` / `503` / `429`) to the UI without faking AI responses.

---

## 8. Environment Configuration

- `GEMINI_API_KEY`: Required server-side secret for Gemini API calls.
- `SESSION_SECRET`: Optional HMAC signing secret (falls back to secure runtime random bytes in dev).
- `PILOT_ADMIN_PASSCODE`: Optional pre-configured admin passcode.
- `PORT`: Defaults to `3000`.

---

## 9. Security Boundaries & Testing / Deployment Approach

- **Trust Boundaries:** All inputs from the browser are untrusted; PII redaction, consent verification, duplicate scoring, and RBAC checks run strictly server-side.
- **MVP vs. Future Scale:**
  - *MVP:* Single Node process + SQLite WAL handles 1 department across 4 districts (~10k–100k grievances/quarter) effortlessly.
  - *Future State-Wide Scale:* Swap `server/db.ts` adapter to PostgreSQL/Cloud SQL (`pgvector` for semantic embeddings) and queue batch NLP ingestion via background workers without changing frontend or API contracts.
- **Verification:** `tsc --noEmit` typechecking, `vite build` production bundling, and automated API integration verification against live Express routes.
