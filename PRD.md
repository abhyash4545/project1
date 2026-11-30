# Product Requirements Document (PRD): SamadhanLens 181

**Document Status:** Draft v1.0 (Pilot Blueprint)  
**Proposed Owner:** Public Service Management Department (PSMD); CM Helpline 181; Participating Line Department  
**Pilot Scope:** 1 Line Department (Public Health Engineering — Rural Water Supply) across 4 Madhya Pradesh Districts (Sehore, Vidisha, Raisen, Bhopal Rural) over 8–12 weeks (Historical Calibration + Shadow-Mode Trial)

---

## 1. Problem Statement & Value Proposition

### 1.1 Problem Statement
CM Helpline 181 handles high-volume citizen grievances across Madhya Pradesh. While existing workflows track ticket routing and disposal speed, ticket-level closure metrics often mask systemic service-delivery failures. Citizens repeatedly file near-identical complaints in the same habitations/blocks, or reopen prematurely closed tickets, because underlying operational root causes (e.g., recurring pump motor burnouts from voltage drops, tail-end pipeline pressure deficits, uncalibrated chlorination schedules, or unverified field closures) go undetected across individual tickets.

### 1.2 Value Proposition
**SamadhanLens 181** adds a preventive analytics and root-cause intelligence layer over existing CM Helpline 181 data—shifting departmental focus from *faster ticket disposal* to *fewer repeat complaints*. It groups bilingual (Hindi/English/Hinglish) grievances into explainable root-cause clusters, surfaces repeat-location hotspots, flags premature or low-quality resolutions, recommends preventive interventions, and tracks whether those interventions actually reduce repeat complaint rates.

### 1.3 Evidence & Baseline Context
- CM Helpline 181 is an established, high-adoption statewide grievance channel in Madhya Pradesh.
- **Decision / Data Request Required:** Current baseline ticket volumes, departmental SLA benchmarks, and historical repeat/reopen rates must be requested directly from PSMD / CM Helpline 181 prior to production calibration. All baseline figures displayed during shadow-mode setup must be labeled as pilot-calibrated estimates until department data is ingested.

---

## 2. Target Users & Personas

1. **PSMD / CM Helpline Nodal Reviewer (`psmd_admin`)**
   - Oversees cross-district trends, monitors emerging service-delivery surges, audits model outputs, manages taxonomy mappings, and tracks pilot success measures.
2. **Line Department Nodal Officer (`dept_nodal`)**
   - Reviews department-wide root-cause clusters, approves or refines preventive SOP interventions, coordinates inter-departmental bottlenecks (e.g., PHE + Power Discom), and monitors action closure rates.
3. **District / Block Field Officer (`district_officer`)**
   - Investigates local hotspot clusters (block/gram panchayat level), validates or rejects AI-proposed root causes via the feedback loop, and executes preventive field interventions.
4. **Governance & Policy Analyst (`analyst`)**
   - Read-only access to de-identified analytics, cluster trends, geospatial distributions, and model audit logs.

---

## 3. Core User Journeys & User Stories

### Journey A: Emerging Root-Cause Detection & Officer Review
- **As a** District Officer, **I want to** see recurring grievance clusters in my blocks ranked by repeat-complaint impact rather than raw ticket count alone, **so that** I can address the underlying field failure once instead of closing 30 repeat tickets individually.
- **As a** Department Nodal Officer, **I want** every cluster to include an explainable bilingual summary citing redacted grievance evidence and reopen signals, **so that** I can verify the diagnosis before committing field resources.

### Journey B: Bilingual Intake, Consent-Gated Audio & Duplicate Detection
- **As a** PSMD Reviewer running a shadow-mode trial, **I want** incoming Hindi, Hinglish, and English grievances automatically stripped of PII before NLP processing, mapped to departmental taxonomy, and checked for near-duplicate repeat submissions, **so that** citizen privacy is protected and repeat-location signals are preserved.
- **As an** Officer reviewing voice-derived transcripts, **I want** speech-to-text processing strictly gated on explicit citizen consent metadata, **so that** non-consented audio is never transcribed or stored.

### Journey C: Preventive Intervention & Feedback Loop
- **As a** District Officer, **I want to** accept, refine, or reject an AI-recommended root cause and convert accepted diagnoses into tracked preventive interventions (with target block, owner, due date, and pre/post repeat rate tracking), **so that** system accuracy improves and interventions demonstrably lower repeat complaints.

---

## 4. Features & Functional Requirements

| ID | Feature | Functional Requirements | Priority |
| :--- | :--- | :--- | :--- |
| **FR-1** | **PII Redaction Gate** | Deterministically mask phone numbers, Aadhaar-style 12-digit IDs, emails, and personal identifiers prior to storage and LLM inference. Log redaction counts in `audit_logs`. | MVP |
| **FR-2** | **Hindi/English NLP & Taxonomy Mapping** | Classify redacted Hindi (Devanagari), Hinglish, and English grievance text into CM Helpline 181 department categories, subcategories, and resolution-quality risk signals. | MVP |
| **FR-3** | **Duplicate & Repeat-Location Detection** | Detect near-duplicate text and spatial-temporal clustering (same block/ward + service + 30-day window) and compute repeat/reopen indicators. | MVP |
| **FR-4** | **Root-Cause Clustering & Explainable Summaries** | Group recurring grievances into root-cause clusters with bilingual explainable summaries, evidence snippets, and confidence/severity context. | MVP |
| **FR-5** | **Geospatial District & Block Hotspot View** | Interactive district/block map and tabular breakdown showing repeat complaint density, reopen rates, and active cluster hotspots across pilot districts. | MVP |
| **FR-6** | **Trend Alerts** | Automatically flag statistically elevated 7-day/14-day spikes by block and root cause with alert triage status (`open`, `acknowledged`, `resolved`). | MVP |
| **FR-7** | **Officer Feedback Loop** | Allow officers to `Accept`, `Refine Cause`, or `Mark False Positive` on any cluster or analyzed grievance, feeding into calibration metrics. | MVP |
| **FR-8** | **Preventive Intervention Tracker** | Create, assign, update, and close preventive field interventions linked to a root-cause cluster, tracking pre-intervention vs. post-intervention repeat rates. | MVP |
| **FR-9** | **Consent-Gated Speech-to-Text** | Support audio transcription **only** when explicit consent flag (`audioConsentVerified = true`) is provided; reject unconsented audio payloads server-side. | MVP |
| **FR-10** | **Governance & Audit Log** | Immutable audit trail recording PII redactions, Gemini model inferences, guardrail checks, and officer feedback/intervention actions. | MVP |

---

## 5. Non-Functional Requirements

- **Privacy & Safety Guardrails (Non-Negotiable):**
  - **No Automated Adverse Action:** The system must never recommend disciplinary action, penalties, or automated scoring against individual citizens or officers. All outputs are strictly advisory.
  - **Identity Protection:** Raw complainant phone numbers, names, and ID numbers must never be exposed in analytics views or sent to external LLM APIs.
  - **Model Auditability:** Every AI classification/cluster synthesis records model ID, prompt version, timestamp, and officer validation outcome.
- **Performance:** Dashboard views load in `< 1.5s`; single-grievance NLP analysis completes in `< 5s` with graceful loading and timeout handling.
- **Accessibility & Bilingual Support:** WCAG 2.1 AA contrast compliance; clean rendering of both Devanagari (Hindi) and Latin (English/Hinglish) scripts.
- **Security:** Server-side API key isolation, server-enforced RBAC, parameterized SQL queries, and strict input validation.

---

## 6. Pages & Screens

1. **Overview (`/`)** — Pilot KPI strip (Repeat Complaint Rate, Active Root-Cause Clusters, Emerging Alerts, Intervention Closure Rate), 12-week repeat trend chart, top active clusters, and recent emerging alerts.
2. **Root Causes (`/clusters`)** — Searchable, filterable cluster ledger with bilingual explainable summaries, linked redacted grievances, reopen/duplicate signals, officer feedback controls, and "Create Preventive Intervention" action. Also includes the **Live Bilingual Grievance & Consented Audio Analyzer** drawer/panel.
3. **Geo Hotspots (`/geo`)** — Interactive 4-district Madhya Pradesh pilot spatial map + block-level density table showing repeat rates, top root cause per block, and cross-department dependencies.
4. **Interventions (`/interventions`)** — Preventive intervention tracker with status transitions (`planned`, `in_progress`, `completed`, `verified`), action closure rates, and pre/post repeat-rate impact comparison.
5. **Governance & Audit (`/governance`)** — Pilot success measures scorecard (F1 calibration, root-cause acceptance rate, time-to-detect, action closure), safety guardrail policy checks, PII redaction & model audit log, and officer role management.

---

## 7. Roles & Permissions

| Capability | `analyst` | `district_officer` | `dept_nodal` | `psmd_admin` |
| :--- | :---: | :---: | :---: | :---: |
| View de-identified dashboards, clusters, geo & metrics | Yes | Yes | Yes | Yes |
| Submit Officer Feedback (`Accept`/`Refine`/`Reject`) | No | Yes | Yes | Yes |
| Create & Update Preventive Interventions | No | Yes (own district) | Yes | Yes |
| Run Live NLP Analysis / Ingest De-identified Batch | No | Yes | Yes | Yes |
| View Audit Logs & Manage Pilot Users/Guardrails | No | Audit Read | Audit Read | Full |

---

## 8. Data Requirements & Integrations

- **Core Datasets:** De-identified grievance text (Hindi/English), department, category, sub-category, created/closed timestamps, district & block aggregation (no exact residential GPS), status, reopen count, duplicate group ID, public service standards / SLA rules.
- **Integrations:**
  - **CM Helpline 181 Export / Shadow Feed:** De-identified CSV/JSON batch ingestion API (placeholder for live NIC/State portal connector pending department approval).
  - **Gemini API (`@google/genai` server-side):** `gemini-4-hydrogen` for bilingual NLP taxonomy mapping, root-cause synthesis, duplicate similarity assessment, and advisory intervention recommendations; `gemini-3.5-transcribe` strictly for consent-verified audio clips.

---

## 9. Loading, Empty & Error States

- **Loading:** Structural skeleton rows/cards matching exact layout geometry during API/AI operations; clear inline progress state during live NLP inference.
- **Empty:** Contextual empty-state message explaining why no records match current district/status filters, with a one-click "Reset Filters" or "Ingest Sample Pilot Batch" action.
- **Error:** Non-destructive inline alert banners displaying human-readable cause and retry action (never exposing stack traces or API secrets).

---

## 10. MVP Scope, Out-of-Scope & Success Criteria

### MVP Scope (8–12 Week Pilot)
- Single line department (PHE Rural Water Supply) across 4 MP districts.
- De-identified batch ingestion + single grievance bilingual analyzer + consented STT gate.
- Root-cause clustering, duplicate/repeat-location detection, 4-district spatial hotspot view, trend alerts, officer feedback loop, preventive intervention tracker, and audit log.

### Out of Scope (Phase 2+)
- Automated ticket closure or routing write-backs to CM Helpline 181 production DB.
- Citizen-facing portal or WhatsApp bot.
- Officer performance appraisal or punitive SLA scoring.
- Multi-department state-wide rollout prior to shadow-mode validation.

### Success Measures
1. **Taxonomy Classification F1:** $\ge 0.82$ on bilingual pilot validation set.
2. **Root-Cause Review Acceptance Rate:** $\ge 75\%$ of AI-synthesized clusters accepted or refined (not rejected) by officers.
3. **Repeat Complaint Rate Reduction:** Measurable downward trend in target blocks 4 weeks post-intervention.
4. **Time to Identify Emerging Issue:** $< 72$ hours from anomalous block-level spike onset.
5. **Preventive Action Closure Rate:** $\ge 80\%$ of approved interventions executed within target SLA.

### Decisions Requiring Stakeholder Approval
1. Formal sign-off from PSMD & PHE on historical de-identified data schema and 4-district pilot selection.
2. Confirmation of citizen voice-recording consent verification flag format in CM Helpline 181 exports.
3. Approval of departmental SLA baselines and cross-departmental escalation protocol (e.g., PHE ↔ Power Discom).
