# PRD v1.3 vs platform — implemented / to implement

Audit date: 2026-12-06 (replaces the audit of 2026-11-15). Spec: `MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` (v1.3 content, Game Rules v2 wins).
Method: PRD re-read in full, then checked against the code and the status table in `PRD_COMPLETION_PLAN.md` (1 Dec) plus the git history up to 6 Dec (runs 3a and 3b). Items the plan already marked done were not re-tested one by one. Nothing was clicked through in a browser for this audit.

**Automated checks (6 Dec):** rules tests 61/61 pass · `tsc` clean. Database tests were **not run** (they write to the hosted QA season, which now holds real results). Last recorded result: 13/13 on 29 Nov; the tests added since (migrations 036–043: `a1`, `a3`, `a4-a7`, `a5`, `a6`, `a8`) have not been re-run in this audit. ESLint not re-run (last recorded: 0 errors, 34 warnings).
**Status legend:** DONE · PARTIAL · MISSING · PRD-OPEN (client has not decided) · UNVERIFIED.

**Summary:** the core game, the six rankings, the player / club / match pages, Hall of Fame, My Space and the admin console are built. 7 of the 8 defects of 15 Nov are fixed. What is left: 6 missing features (A2, B4, B5, B8, B9, B15), 2 partial items (C1, C5), the launch work (L1–L9), the R2/R3 responsive checks, and everything waiting on a client answer.

---

## A. Defects

| # | Gap | Status | Note |
|---|---|---|---|
| A1 | Bench players credited the Budget | **DONE** (1 Dec, migration 036) | Bench keeps its prime for squad value and the Bench ranking; no money to the Budget. |
| A2 | **Postponed-match deferred earnings** (§13) | **MISSING** | Postponed players are skipped and nothing is paid later. No table of original starters, no "Valider le match reporté" action, no 70/30 payout. Blocked by D13. |
| A3 | Squad built while frozen not held back (§6.2) | **DONE** (038) | |
| A4 | Tax / commission trusted from the app | **DONE** (037) | Both RPCs recompute with `rule_num` and raise STALE_* on a mismatch. |
| A5 | Honours only at season end | **DONE** (041) | Per settlement and after the first half; rollback removes them. |
| A6 | Rank-change arrows wrong for phases | **DONE** (039) | |
| A7 | Hard-coded values bypassed Barèmes | **DONE** (037) | Floor, demand, Mercato step and starting budget are read from `rules_settings`. |
| A8 | Hall of Fame truncated reads | **DONE** (040, 042) | Aggregated in SQL. |

## B. Missing features

| # | Feature | PRD | Status |
|---|---|---|---|
| B1 | "Next match in…" countdown | §1.3, §20.4 | **DONE** (run 3a). Placement has no Figma frame; client to confirm. |
| B2 | Public match page, score boxes link to it | §26.2 | **DONE** (`/ligue-1/matchs/[id]`). Open: goalkeeper glove icon asset; minutes shown for incoming substitutes. |
| B3 | Player quick panel and full profile | §20.9 | **DONE** |
| B4 | Free unlimited transfers until the initial squad is validated | §6.2 | **MISSING** (no `validated_at`). Blocked by D14. |
| B5 | Mercato window, thaw and honours run automatically | §7.5, §9.1 | **MISSING** (no cron, every phase change is manual). The PRD allows manual admin steps (§7.5, §19.4), so this is a convenience, not a PRD violation. Blocked by D16. |
| B6 | Prediction states and tooltip | §12.6 | **DONE** |
| B7 | Transaction history with filters | §5, §20 | **DONE** (type, matchday, 7/30/90 days; linked from My Space and the profile). Exact fields are still D12. |
| B8 | Duplicate-account report for admins | §18 | **MISSING.** Only the per-manager "Comptes liés" card exists; no screen groups accounts by IP hash. |
| B9 | Admin historical browser and "Clôture complète" step | §19.4 | **MISSING** |
| B10 | Chosen trophy in all rankings | §16.2 | **DONE** |
| B11 | Friends search | §17 | **DONE** |
| B12 | Clean-sheets column, goalkeeper columns | §15.2 | **DONE** |
| B13 | Players' Mercato record in Hall of Fame | §16A | **PRD-OPEN** (D11). Only the manager version exists. |
| B14 | Remaining tooltips | §26.1 | **DONE** (captain N/6, quota, +/−); visual placement checked in run 3b. |
| B15 | Admin dashboard to the Figma design | — | **MISSING.** Old dashboard in place; frame not exported (D17). |

## C. Partial

| # | Feature | PRD | Status |
|---|---|---|---|
| C1 | Real value formula (`a`/`v` ±10k term) | §10.3 | **PARTIAL / PRD-OPEN** (D1). Only the primes term moves the value. |
| C2 | Demand effect on direct transfers | §10.4 | **DONE in code** (±20k market / ±10k real, now in Barèmes). Amounts still to be confirmed by the client (D4). |
| C3 | Sidebar ranking window | §20.4 | **DONE** as top 5 + me ±2 (client changed the spec). |
| C4 | Sidebar "Mon effectif" | §15.2 | **DONE** (sum of squad `marketfoot_value`). |
| C5 | Full admin click-through | §19 | **UNVERIFIED.** QA admin login exists and screens were checked on 29 Nov. Never run through end to end: trophy image upload, a full Mercato cycle, reset, ban, delete. Correction flow = rollback + republish. |
| C6 | Roster edits on an active season | §19.1 | **DONE** (035) |
| C7 | Responsive layout | §22 | **PARTIAL.** Built and desktop-checked (27 pages, 0 px difference). Not yet screenshot-checked at 393 px: some screens (Hall of Fame, My Settings, both player variants, manager-profile tabs); admin at 393 px and every screen at 768 px have no frame (R2, R3). |
| C8 | Mercado → Mercato wording | §2.1 | **DONE** in visible text; internal names stay `mercado_*`. |
| C9 | Profile season selector | §17 | **DONE** (dropdown, `?season=`). |
| C10 | My Space legal links and consent | §17 | **DONE** (links, deletion). Field mapping vs the Figma frame not re-checked. |
| C11 | Player and match links everywhere | §26.2 | **DONE** in the places swept in run 3a; no full sweep since. |
| C12 | Past-match primes read from stored rows | — | **DONE** |

## D. PRD-OPEN (nothing to build until the client answers)

Year-1 value update and initial-value formula (§10.2) · bonus scales and per-season cap · tax tables · negative prediction payout and which gamers form the average (§12.5; code currently deducts a negative G and averages active squads) · ranking eligibility and tie-break (currently by gamer id) · hat-trick and 8-saves bonus lines · GK-only saves · Performance Index bar · phase names (Freeze / Fixing / Open) · reset-account scope for rankings/trophies/history · Mercato under Managers vs Players · transaction-history fields · dark theme (a theme switch exists; client has not signed it off).

## E. Where the code now differs from the PRD text (client decisions, not defects)

- **Bonuses:** PRD §6.4 lists six (Cholismo, Turpin, Clean Sheets, Out of the Fridge, Caviar, Fergie Time). On 6 Dec the client changed this to **eight** (Football Champagne, Caviar en stock, La chatte à Dédé, Here we go, Sorti du frigo, Prime Time, Draps propres, Cholismo); Turpin, Clean Sheets and Fergie Time were retired (migration 043). The PRD is out of date here.
- **Starting budget:** flat 100 M€ (29 Nov) replaces the §5.1 formula.
- **Sidebar ranking:** top 5 + the manager with 2 above and 2 below, instead of "centred among neighbours".
- **Prime scales and tax rates:** "primes per player" use the Figma Barèmes with playing-time weighting (PH/PB) and 150 k€ per correct prediction; both are editable in Barèmes.
- **Provisional constants still at PRD v3.2.0 values:** tax 8/7/6 and 10/9/8, 70/30 split, demand ±20k, commission 100 000.

## F. Done (verified in code)

- **Auth & onboarding:** welcome, sign-up, Google OAuth (needs provider configured for production), team creation, 3/6/5/5 squad with budget and 4-per-club checks.
- **Finance:** budget, blocked account (70/30, negatives 100 % to Budget), ledger, total wealth, starters-only earnings.
- **Squad & lineup:** 1-4-3-3, captain rules (≤ 6 uses, counter), freeze = kickoff − 2 h enforced in SQL, one bonus per matchday locked 2 h before first match, squad activation when built while frozen.
- **Transfers & Mercato:** combined quota of 4, order book, server-side tax and commission checks, closing price (÷ 2, floor 500 000), initial-squad sales not counted, negative-budget exception, cancellation.
- **Predictions:** 1/N/2, formula G with ±2 M clamp, 70/30, green/red/black result states.
- **Rankings:** six rankings, whole season / halves / matchday, search, friends filter, sortable, paged, rank arrows per period.
- **Honours & Hall of Fame:** points table per §16.1, awarded per settlement, trophies with chosen trophy, podium + top 10 + own rank, SQL aggregation.
- **Players, Ligue 1, clubs:** Overall / Performance / Speculation (3 periods) views, goalkeeper columns, player profile, club page, results and ranking (general / home / away), public match page.
- **Friends & profiles:** friends with search, public profile, season dropdown, performance and history, My Space (avatar, club, password, theme, legal links, deletion).
- **Admin:** dashboard, saisie and match sheet, publish and rollback, season pages, Mercato controls, managers (ban, delete, reset, adjust, linked accounts), Barèmes in DB, parameters, audit log, export.

## G. Order of work (open items only)

1. Client answers (D list in the completion plan) — they unblock A2, B4, B5, B13, B15, C1.
2. Admin click-through on the QA season (C5), then B8 and B9.
3. Responsive R2 / R3 checks.
4. Launch L1–L9 (production Supabase and hosting, real data, Play Store compliance).
5. Re-run the database tests and ESLint, then update this file.
