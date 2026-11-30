# Engineering & Coding Rules (AGENTS.md): SamadhanLens 181

**Project Source of Truth:** `PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`

---

## 1. General Discipline
- Always inspect existing files before modifying them.
- Follow the documented architecture and MVP scope; do not add unrequested microservices, external databases, or speculative abstractions.
- Do not make unrelated edits to working code.

## 2. Type Safety & Code Quality
- Strict TypeScript across `server/` and `src/`. Avoid `any`; define shared interfaces in `src/types.ts` and validate runtime boundaries with `zod`.
- Keep functions modular and single-purpose. Use descriptive domain-native names (`redactGrievancePii`, `detectNearDuplicates`, `synthesizeClusterAdvisory`).

## 3. Project & Folder Structure
- Backend code lives exclusively under `/server/` and `/server.ts`.
- Frontend code lives exclusively under `/src/`.
- Never import `@google/genai` or `node:sqlite` in `/src/`. Never import browser/React code in `/server/`.

## 4. Component Reuse & Design System Compliance
- Follow `DESIGN.md` strictly:
  - Maintain the 3-zone Top Bar Contract (wordmark, 5 nav links, 1 primary action).
  - Never wrap static metadata (districts, statuses, counts, timestamps) in pill capsules—use clean unboxed text with `·` separators.
  - Use `tabular-nums` on all numeric metrics, table counts, and dates.
  - Avoid `border-l-4` accent stripes, nested card sandwiches, fake telemetry tickers, or decorative status dots.
  - Handle loading, empty, and error states on every data view.

## 5. Security, Privacy & Guardrails
- **Secrets:** Never hardcode API keys or secrets. Access `GEMINI_API_KEY` and `SESSION_SECRET` solely via `process.env` on the server.
- **No Browser Token Storage:** Hold session Bearer tokens in React memory only—never `localStorage` or `sessionStorage`.
- **SQL Safety:** Use parameterized prepared statements (`?` placeholders) exclusively; never concatenate user input into SQL strings.
- **PII Protection:** Run `redactGrievancePii` before persisting grievance text or sending text to Gemini APIs.
- **Consent Gate:** Reject any audio transcription request lacking `audioConsentVerified === true`.
- **No Adverse Action:** Never add features or prompts that rank, penalize, or blacklist individual officers or citizens.

## 6. Dependency Management
- Do not install extra npm packages without architectural justification. Keep the dependency footprint minimal.

## 7. Testing & Verification
- Before concluding any task:
  1. Run TypeScript typechecking (`npm run lint`).
  2. Run production build (`npm run build`).
  3. Verify API endpoints and UI workflows end-to-end without console or server errors.
