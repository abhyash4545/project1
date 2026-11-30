# Design System & UX Specification (DESIGN.md): SamadhanLens 181

**Source of Truth:** `PRD.md`  
**Domain:** Civic Governance & Public Service Delivery Analytics

---

## 1. Visual Direction & Design Principles

SamadhanLens 181 uses a **Civic Editorial Dashboard** aesthetic built for senior government administrators, departmental nodal officers, and field engineers.

### Core Principles
1. **Clarity Over Ornamentation:** Officers scan dense bilingual grievance evidence and district tables under time pressure. Every pixel must serve comprehension—no decorative gradients, floating glow effects, or unsolicited telemetry tickers.
2. **Advisory Transparency:** AI-generated root causes and recommendations must be visually distinct from verified historical facts and explicitly paired with explainable evidence and officer review controls.
3. **Zero-Pill Metadata Discipline:** Static metadata (district names, block names, timestamps, repeat counts, status labels) renders as clean unboxed text separated by typographic delimiters (`·`, `/`) or structured table columns—never cluttered pill badge capsules.
4. **Single-Elevation Depth:** Flat structural surfaces separated by crisp `1px` hairline borders (`#E2E8F0`) and generous whitespace. Never nest bordered cards inside other bordered cards.

---

## 2. Colors & Typography

### 2.1 Color System (60-30-10 Distribution)
- **60% Dominant Neutral Canvas:** `#F8FAFC` (Slate 50 — cool neutral page canvas)
- **30% Structural Surfaces & Borders:**
  - Card / Panel Surface: `#FFFFFF`
  - Subtle Table Header / Well: `#F1F5F9`
  - Hairline Border: `#E2E8F0`
  - Primary Ink: `#0F172A`
  - Secondary Ink: `#475569`
  - Muted Metadata Ink: `#64748B`
- **10% Accent Budget:**
  - Primary Civic Indigo/Slate: `#1E3A5F` (hover `#162D4A`) — reserved strictly for primary CTAs, active navigation indicators, and interactive focus rings.
- **Semantic State Palette (Always paired with explicit text labels):**
  - **Nominal / Resolved / Verified:** `#15803D` (text/indicator) on `#F0FDF4` subtle surface where needed
  - **Emerging Trend / Advisory / In Progress:** `#B45309` on `#FFFBEB`
  - **Critical Repeat Surge / High Reopen Risk:** `#B91C1C` on `#FEF2F2`

### 2.2 Typography (2+1 Font Rule)
- **Display & Headings:** `Plus Jakarta Sans` (Weights 600, 700) — authoritative civic geometry, `text-wrap: balance` on headlines.
- **Body & Bilingual Prose:** `Public Sans` (Weights 400, 500, 600) — high-legibility institutional sans-serif with clean fallback to `Noto Sans Devanagari` / system Devanagari fonts for Hindi grievance text (`14px–15px`, `line-height: 1.55`).
- **Tabular Data & Identifiers:** `JetBrains Mono` (Weights 400, 500) with `font-variant-numeric: tabular-nums` on all ticket IDs, repeat rates, timestamps, and percentages.

---

## 3. Spacing & Layout System

- **Viewport Baseline:** 1440px desktop-first workspace (`max-w-[1360px]` centered main container with `px-6 lg:px-8`), responsive down to 375px mobile.
- **Spacing Scale:** `4px` base unit. Container outer padding (`20px–24px`) is always $\ge$ inner child spacing (`12px–16px`).
- **Radius Scale:** Consistent `8px` (`rounded-lg`) for primary panels/containers and `6px` (`rounded-md`) for buttons and form inputs (`r_inner <= r_outer - padding`).
- **No Thick Left Accent Borders:** Avoid `border-l-4` callouts; use uniform `1px` borders or subtle surface contrast.

---

## 4. Navigation & Top Bar Contract

Strict 3-zone single-row header (`h-16`, `border-b border-slate-200 bg-white`):
1. **Brand Zone (Left):** Single-line wordmark `SamadhanLens 181` (`whitespace-nowrap shrink-0`). No adjacent subtitle chips or status dots.
2. **Primary Navigation (Center):** 5 single-line text links (`Overview`, `Root Causes`, `Geo Hotspots`, `Interventions`, `Governance`) with clean active bottom underline (`border-b-2 border-[#1E3A5F]`).
3. **Primary Action (Right):** Single primary button (`Officer Sign In` when guest; `Analyze Grievance` when authenticated). Secondary workspace filters and pilot-mode context live in the workspace toolbar below the header, never crowding the top bar.

---

## 5. Reusable Components

1. **MetricStrip (4-Column KPI Row):** Flat hairline-bordered row displaying metric label, large tabular figure (`tabular-nums`), unit/timeframe, and directional delta text.
2. **ClusterRow / ClusterDetailPanel:** Displays cluster title, primary root-cause hypothesis, unboxed metadata line (`PHE · Sehore · 18 grievances · 42% reopen rate`), explainable bilingual evidence block, and Officer Feedback controls (`Accept`, `Refine`, `Flag False Positive`).
3. **DataTable:** Compact `40px` row height, left-aligned text, right-aligned `tabular-nums` figures, keyboard-accessible row selection.
4. **SegmentedFilterBar:** Interactive `<button>` group for District and Status filtering (`whitespace-nowrap shrink-0`).
5. **AdvisoryBanner:** Calm, bordered notice clarifying that AI diagnoses are advisory only and no automated adverse action is permitted.
6. **GrievanceAnalyzerDrawer:** Slide-over/modal form supporting Hindi/English text input, explicit audio consent checkbox (`audioConsentVerified`), live PII redaction preview, duplicate match check, and structured Gemini root-cause output.

---

## 6. Forms & Validation

- Explicit `<label>` above every field, `40px` minimum input height (`py-2 px-3`), visible `:focus-visible` outline (`ring-2 ring-[#1E3A5F]`), and inline validation messages below invalid fields.
- Consented speech-to-text upload/transcript field remains disabled until the **"Citizen explicit audio consent verified"** checkbox is checked.

---

## 7. Loading, Empty & Error States

- **Loading:** Neutral slate pulse skeletons matching table/panel dimensions (`<= 2px` geometry shift). During Gemini NLP analysis, display step-by-step plain-language progress (`Redacting PII → Checking duplicates → Mapping root cause`).
- **Empty:** Centered editorial message explaining active filters yielded 0 records, paired with a single `"Clear Filters"` button.
- **Error:** Bordered inline banner with crisp text error message and `"Retry"` button. Never fail silently.

---

## 8. Interactions & Animations

- Routine hover, tab switch, and drawer transitions settle within `150ms–200ms` using `cubic-bezier(0.16, 1, 0.3, 1)` on `transform` and `opacity` only.
- Respect `prefers-reduced-motion` via standard CSS media query and Framer Motion `reducedMotion="user"`.

---

## 9. Responsive & Accessibility Requirements

- **Mobile (< 768px):** Top bar collapses nav links into a clean horizontal scroll strip or compact menu drawer; KPI strip stacks `1 col` (`sm:grid-cols-2 lg:grid-cols-4`); tables scroll horizontally inside `overflow-x-auto` containers.
- **Accessibility:** WCAG AA `>= 4.5:1` contrast, keyboard tab order across all interactive tabs/buttons/rows, `aria-current="page"` on active nav tab, `aria-live="polite"` for NLP analysis status updates, minimum `40px` touch targets (`44px` on mobile).

---

## 10. Page-Level Layout Guidance

- **Overview:** Workspace context bar (Department + District Filter + Pilot Mode notice) → 4-Column KPI Strip → 2-Column Split (Left 7 cols: 12-Week Repeat Trend & Cluster Volume SVG Chart; Right 5 cols: Active Emerging Trend Alerts) → High-Impact Root-Cause Clusters Table.
- **Root Causes:** Filter bar + `"Analyze Grievance"` button → Split master-detail workspace (Left: Root-Cause Cluster list; Right: Explainable bilingual summary, redacted grievance evidence list, duplicate indicators, Officer Feedback & `"Create Intervention"` trigger).
- **Geo Hotspots:** District selector → 2-Column Split (Left: Interactive 4-District & Block Spatial SVG Map with repeat-intensity shading; Right: Block-by-Block Hotspot Ledger).
- **Interventions:** Action Closure KPI summary → Filterable Preventive Interventions Table + Inline Status/Outcome Updater & `"New Intervention"` form.
- **Governance:** Pilot Success Measures Benchmark grid → Safety Guardrail Verification checklist → PII & Model Inference Audit Log → Pilot Officer Accounts & Role Management.
