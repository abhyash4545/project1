# Database Design (DATABASE.md): SamadhanLens 181

**Source of Truth:** `PRD.md`, `ARCHITECTURE.md`  
**Database Engine:** SQLite (`node:sqlite` `DatabaseSync`, WAL mode, `foreign_keys = ON`)

---

## 1. Entity-Relationship Overview

```
users ───────────────< interventions >─────── root_cause_clusters
  │                                                   ▲
  │                                                   │ (cluster_id)
  └──────────────────< officer_feedback >─────── grievances
                                                      │
trend_alerts ───────── (district, block, cluster_id) ─┘
audit_logs (immutable governance & AI inference trail)
```

---

## 2. Tables & Columns

### 2.1 `users`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | UUID |
| `email` | `TEXT` | `UNIQUE NOT NULL` | Officer official email |
| `name` | `TEXT` | `NOT NULL` | Display name |
| `role` | `TEXT` | `NOT NULL CHECK(role IN ('psmd_admin','dept_nodal','district_officer','analyst'))` | RBAC role |
| `department` | `TEXT` | `NOT NULL` | Assigned department (e.g., `PHE`) |
| `district` | `TEXT` | `NULL` | Assigned district for `district_officer` |
| `password_hash` | `TEXT` | `NOT NULL` | `salt:scryptHash` |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 timestamp |

### 2.2 `root_cause_clusters`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | Cluster ID (e.g., `RC-PHE-001`) |
| `title` | `TEXT` | `NOT NULL` | Concise root-cause title |
| `department` | `TEXT` | `NOT NULL` | Line department |
| `category` | `TEXT` | `NOT NULL` | CM Helpline taxonomy category |
| `primary_district` | `TEXT` | `NOT NULL` | Dominant pilot district |
| `affected_blocks` | `TEXT` | `NOT NULL` | JSON array of block names |
| `root_cause_summary_en` | `TEXT` | `NOT NULL` | Explainable English summary |
| `root_cause_summary_hi` | `TEXT` | `NOT NULL` | Explainable Hindi summary |
| `evidence_signals` | `TEXT` | `NOT NULL` | JSON array of redacted evidence indicators |
| `recommended_sop` | `TEXT` | `NOT NULL` | Advisory preventive action |
| `severity` | `TEXT` | `NOT NULL CHECK(severity IN ('critical','elevated','moderate'))` | Priority tier |
| `status` | `TEXT` | `NOT NULL CHECK(status IN ('active','monitoring','resolved'))` | Cluster lifecycle |
| `review_status` | `TEXT` | `NOT NULL CHECK(review_status IN ('pending','accepted','refined','rejected'))` | Officer feedback state |
| `grievance_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Linked grievances |
| `repeat_rate_pct` | `REAL` | `NOT NULL DEFAULT 0` | % repeat/reopened |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 |
| `updated_at` | `TEXT` | `NOT NULL` | ISO-8601 |

### 2.3 `grievances` (Strictly De-Identified)
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | De-identified reference ID (`CM181-XXXX`) |
| `external_ref` | `TEXT` | `NOT NULL` | Masked CM Helpline ticket hash |
| `department` | `TEXT` | `NOT NULL` | Department code |
| `category` | `TEXT` | `NOT NULL` | Mapped taxonomy category |
| `subcategory` | `TEXT` | `NOT NULL` | Mapped sub-category |
| `district` | `TEXT` | `NOT NULL` | District name |
| `block` | `TEXT` | `NOT NULL` | Block/Tehsil aggregation (no street/house PII) |
| `language` | `TEXT` | `NOT NULL CHECK(language IN ('hi','en','mixed'))` | Source language |
| `redacted_text` | `TEXT` | `NOT NULL` | PII-scrubbed grievance text |
| `pii_redacted_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Count of masked tokens |
| `audio_consent_verified` | `INTEGER` | `NOT NULL DEFAULT 0` | Boolean (0/1) consent gate |
| `status` | `TEXT` | `NOT NULL CHECK(status IN ('open','in_progress','closed','reopened'))` | Ticket status |
| `reopen_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Number of citizen reopens |
| `is_repeat_location` | `INTEGER` | `NOT NULL DEFAULT 0` | Spatial repeat flag |
| `duplicate_group_id` | `TEXT` | `NULL` | Near-duplicate cluster key |
| `resolution_quality_flag` | `TEXT` | `NOT NULL` | e.g., `normal`, `premature_closure_risk`, `cross_dept_dependency` |
| `cluster_id` | `TEXT` | `NULL REFERENCES root_cause_clusters(id) ON DELETE SET NULL` | Linked cluster |
| `filed_at` | `TEXT` | `NOT NULL` | ISO-8601 date |
| `closed_at` | `TEXT` | `NULL` | ISO-8601 date |

### 2.4 `interventions`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `INT-XXX` |
| `cluster_id` | `TEXT` | `NOT NULL REFERENCES root_cause_clusters(id) ON DELETE CASCADE` | Target cluster |
| `title` | `TEXT` | `NOT NULL` | Preventive intervention title |
| `action_plan` | `TEXT` | `NOT NULL` | Operational SOP / field steps |
| `department` | `TEXT` | `NOT NULL` | Responsible department |
| `district` | `TEXT` | `NOT NULL` | Target district |
| `block` | `TEXT` | `NOT NULL` | Target block |
| `owner_name` | `TEXT` | `NOT NULL` | Responsible role/officer |
| `status` | `TEXT` | `NOT NULL CHECK(status IN ('planned','in_progress','completed','verified'))` | Execution state |
| `due_date` | `TEXT` | `NOT NULL` | Target SLA date |
| `baseline_repeat_rate` | `REAL` | `NOT NULL` | Pre-intervention repeat % |
| `current_repeat_rate` | `REAL` | `NOT NULL` | Post-intervention repeat % |
| `created_by` | `TEXT` | `NULL REFERENCES users(id) ON DELETE SET NULL` | Creator |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 |
| `updated_at` | `TEXT` | `NOT NULL` | ISO-8601 |

### 2.5 `trend_alerts`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `ALT-XXX` |
| `cluster_id` | `TEXT` | `NULL REFERENCES root_cause_clusters(id) ON DELETE SET NULL` | Related cluster |
| `district` | `TEXT` | `NOT NULL` | District |
| `block` | `TEXT` | `NOT NULL` | Block |
| `title` | `TEXT` | `NOT NULL` | Alert headline |
| `spike_pct` | `INTEGER` | `NOT NULL` | 14-day surge percentage |
| `window_days` | `INTEGER` | `NOT NULL DEFAULT 14` | Detection window |
| `status` | `TEXT` | `NOT NULL CHECK(status IN ('open','acknowledged','resolved'))` | Triage state |
| `detected_at` | `TEXT` | `NOT NULL` | ISO-8601 |

### 2.6 `officer_feedback`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | UUID |
| `cluster_id` | `TEXT` | `NOT NULL REFERENCES root_cause_clusters(id) ON DELETE CASCADE` | Target cluster |
| `user_id` | `TEXT` | `NULL REFERENCES users(id) ON DELETE SET NULL` | Reviewing officer |
| `officer_name` | `TEXT` | `NOT NULL` | Reviewer label |
| `verdict` | `TEXT` | `NOT NULL CHECK(verdict IN ('accepted','refined','rejected'))` | Validation outcome |
| `notes` | `TEXT` | `NOT NULL` | Officer field correction/notes |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 |

### 2.7 `audit_logs`
| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | UUID |
| `event_type` | `TEXT` | `NOT NULL` | `pii_redaction`, `ai_inference`, `officer_feedback`, `intervention_update`, `auth_event` |
| `actor` | `TEXT` | `NOT NULL` | User email or `system` |
| `model_name` | `TEXT` | `NULL` | e.g., `gemini-4-hydrogen` |
| `summary` | `TEXT` | `NOT NULL` | Non-PII audit summary |
| `guardrail_passed` | `INTEGER` | `NOT NULL DEFAULT 1` | Policy check status |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 |

---

## 3. Indexes Based on Real Queries

- `idx_grievances_district_block` on `grievances(district, block, filed_at)` — supports geo hotspot aggregations & 30-day duplicate lookups.
- `idx_grievances_cluster` on `grievances(cluster_id)` — supports cluster drill-downs.
- `idx_clusters_district_status` on `root_cause_clusters(primary_district, status)` — supports filtered cluster listings.
- `idx_interventions_status` on `interventions(status, district)` — supports action closure tracking.
- `idx_audit_created` on `audit_logs(created_at DESC)` — supports chronological audit retrieval.

---

## 4. Sensitive Data Handling & Recovery

- **Zero Raw PII Storage:** Complainant mobile numbers, names, and personal IDs are stripped before DB insertion (`[REDACTED_PHONE]`, `[REDACTED_ID]`, `[REDACTED_NAME]`).
- **Location Aggregation:** Coordinates/locations are stored strictly at `district` and `block` level—never household coordinates.
- **Row-Level Enforcement:** `district_officer` mutations verify `user.district === target.district` in backend route handlers.
- **Backups:** SQLite WAL checkpointing + scheduled encrypted snapshot export of `data/samadhan.db`.
