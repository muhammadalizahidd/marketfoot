# PRD v1.3 completion plan

Date: 2026-11-20. Inputs: `PRD_GAP_ANALYSIS.md` (audit of 2026-11-15), `MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` (v1.3 content, Game Rules v2 wins).
Every item below was re-checked in the code on 2026-11-20. IDs (A1, B3, C8 …) are the gap analysis IDs.

**Effort scale** (rough, one developer): S ≈ ½–1 day · M ≈ 2–3 days · L ≈ 4–5 days.
**Verification** for every item: rules tests (`npm run test:rules`), database tests (`npm run test:database`), `tsc`, and a screenshot of each changed screen (dev-preview fixture or authenticated shot).

---

## 1. Status changes since the 2026-11-15 audit

| ID | Audit said | Now (verified) |
|---|---|---|
| B3 | No player profile page | **Done:** `/joueurs?player=<id>` is the full profile (banner, cards, primes chart, match history). On 2026-11-20 it also gained the value-evolution chart and squad / line-up counts. Only the *quick panel* is still thin (see B3). |
| B2 | Only the admin match sheet exists | **Partial:** a public match detail exists at `/ligue-1?view=results&match=<id>` (score, both rosters, minutes, goals, assists, cards) with "← Retour au classement". |
| B7 | No transaction history screen | **Partial:** `/historique` lists the gamer's ledger (allocation, transfers, settlements, predictions) but has no filters and is not in the navigation. |
| C2 | Direct transfers apply no ±20 k | **Audit was wrong:** `complete_direct_transfer` adds +20 000 € market / +10 000 € real value to the bought player and −20 000 / −10 000 to the sold one, floor 500 000 (`202611080025_admin_operations.sql:143-146`). Only the amounts need client confirmation. |
| Remarques 2 | — | All implemented except the prediction "black" state (folded into B6). |
| Client round of 2026-11-20 | — | Done: value chart, squad + line-up counts, counts hidden until the first Mercato ends, private squads (RLS), history pitch, Marché / Effectifs wording. |

---

## 2. Confirmed defects (A) — fix first

### A1 · Bench players credit the Budget — M
- **Now:** `settlement-service.ts` computes an effect for every snapshot, starter or not, and `calculateSettlementEffect` (`src/rules/settlement.ts:32`) splits each into budget / blocked account. Rankings already separate bench primes in SQL (`ranking_core`), so only the money is wrong.
- **PRD:** §11.1, §6. Only starters feed the Budget. Bench primes are a tally for squad value and the Bench ranking.
- **Plan:**
  1. In `calculateSettlementEffect`, when `!isStarter`: keep `gamerEffect` (the bench prime), set `budgetDelta = lockedAccountDelta = 0`, and flag the row `bench: true`.
  2. Check `commit_matchday_settlement`: if it asserts `budget + locked = gamer_effect`, relax that for bench rows; it must sum finances from starter rows only.
  3. Rollback (`rollback_matchday_settlement`) reverses the stored deltas, so bench rows reverse to 0 with no change.
  4. Player real value is unaffected: it comes from the separate "official" effect.
  5. Test data: re-settle the QA season, or leave it and note the old matchdays.
- **Tests:** rules test (bench player scores → budget 0, gamer effect = prime); database test (settle a day with a scoring bench player → `gamer_finances` unchanged by it).

### A4 · Tax and commission trusted from the app — M
- **Now:** `complete_direct_transfer` and `submit_mercado_order` only check `p_tax >= 0` (`202609200011_transfer_integrity.sql:44,69`).
- **PRD:** §8.4, §9. The tax table is 8/7/6 % inside the window and 10/9/8 % outside; the Mercato commission is 100 000 €.
- **Plan:**
  1. Add a SQL helper `public.rule_num(path text) returns numeric` that reads `rules_settings`. A7 reuses it.
  2. Add `public.transfer_tax(p_value numeric, p_in_window boolean)`, mirroring `src/rules/transfers.ts`.
  3. In both RPCs, compute the tax and commission server-side and raise `STALE_TRANSFER` / `STALE_ORDER` if the client value differs. Keep the signatures so the app doesn't break.
- **Tests:** database test that calls the RPC with a tampered tax and expects the exception; the existing transfer tests must still pass.

### A3 · Squad built while frozen is not held back — S–M
- **Now:** `activation_matchday_id` is written on squad creation and never read.
- **PRD:** §6.2. A squad created after the freeze plays from the next matchday.
- **Plan:**
  1. Where the snapshots are inserted (`admin_transition_matchday`, `settlement_execution_engine.sql:126`), skip squads whose activation matchday number is later than the matchday being frozen.
  2. On My Team, if the squad is not yet active, show "Ton équipe jouera à partir de la journée N".
- **Tests:** database test where a squad is created during the freeze, so it gets no snapshot and no primes for that day.

### A7 · Hard-coded values bypass Barèmes — M
- **Now:** these values are hard-coded:
  - initial budget `AVG * 19 * 0.8 + settled * 0.02` (`202609250017:32`);
  - the floor of 500 000 and ±20 000 / ±10 000 in SQL (`mercado_closing_prices`, `admin_operations:65,143-146`);
  - the same values in `mercado-execution-service.ts:35`.
- **Plan:**
  1. Add the missing keys to `rules_settings` and the Barèmes screen: `market.valueFloor`, `market.directDemandMarket` (20 000), `market.directDemandReal` (10 000), `market.mercatoDemandStep`, `budget.initialCoefficient` (0.8), `budget.perMatchday` (0.02).
  2. Replace the literals in SQL with `rule_num(...)` (from A4) and in TypeScript with `getRulesSettings()`.
  3. One migration per function rewritten (`create or replace`), applied through the pooler.
- **Note:** the initial-budget formula itself is PRD-OPEN (D). This only makes it editable.
- **Tests:** database test that changes the floor in `rules_settings` and checks that a Mercato run respects it.

### A6 · Rank-change arrows wrong for phases — S–M
- **Now:** `read_ranking_table` compares with `ranking_core(..., p_day - 1)` (`202611150030_ranking_table.sql:106`). For the first-half and second-half periods the window bounds are ignored, and Palmarès has no previous rank.
- **Plan:**
  - Compute the previous rank with the same period. For `first` / `second`, use "through day − 1 within that half"; at the first day of a half there is no arrow.
  - For Palmarès, take the previous rank from honours points as of the previous settlement.
- **Tests:** database test with 3 settled days, checking the arrows for each period.

### A5 · Honours awarded only at season end — M (after A1)
- **Now:** `award_season_honours` runs only from "Terminer la saison" (`202611080024:86`). The "Primes" honours read a cumulative total that includes bench primes.
- **PRD:** §16.1. Matchday honours are awarded at each settlement, first-half honours after the last first-half matchday, season honours at the end.
- **Plan:**
  1. Split the function into `award_matchday_honours(p_settlement)` and `award_period_honours(p_season, 'first' | 'season')`, made idempotent with a unique key.
  2. Call the matchday function from settlement commit, and the first-half function when the last first-half matchday settles.
  3. Change the Primes source to starter-only effects (done once A1 lands).
  4. Rollback removes the honours of the rolled-back settlement.
- **Tests:** database tests for matchday honours after settlement, removal after rollback, and first-half honours at day 17.

### A8 · Hall of Fame reads silently truncated — M
- **Now:** `hall-of-fame-repository.ts` uses `.limit(100000)` and `.limit(50000)`. The Supabase API also caps every response at its max-rows setting (1 000 by default), so truncation probably starts at 1 000 rows. Check the project's API settings.
- **Plan:** move each Hall of Fame category into one SQL function (`hall_of_fame(p_scope)`) that returns the podium and top-10 rows, aggregated in the database. The repository becomes a single RPC call.
- **Tests:** seed more than 1 000 effect rows (the `seed-community` script can do it) and compare the SQL result with a direct query.

### A2 · Postponed-match deferred earnings — L
- **Now:** postponed players are skipped and counted (`settlement.ts:24`, `deferredPlayers`). Nothing is stored or paid later.
- **PRD:** §13. The original line-up (starters and captain) is kept. When the match is played, primes are paid with the 70/30 split and player values move.
- **Plan:**
  1. Table `deferred_player_effects`: `match_id`, `original_matchday_id`, `snapshot_id`, `gamer_id`, `player_id`, `is_starter`, `is_captain`, `status pending|paid|reversed`, `settlement_id`.
  2. At settlement, insert one row per affected snapshot instead of only counting it.
  3. In admin Saisie, a postponed match gets a "Valider le match reporté" action. It calls `settle_deferred_match(p_match)`, which reuses the rules module with the stored starter and captain flags and writes ledger, finance and value rows.
  4. Rollback of that action, plus audit entries.
  5. UI: in My Team history and the profile, show "Prime différée (match reporté)" until it is paid.
- **Open (client):** whether deferred primes count toward the original matchday's ranking or the payout day's. The PRD doesn't say.
- **Tests:** a full cycle (postpone → settle day → play the match later → pay → roll back) in the database tests.

---

## 3. Missing features (B)

| ID | Item | Now (verified) | How to complete | Effort |
|---|---|---|---|---|
| B1 | "Next match in…" countdown (§1.3, §20.4) | Nothing in the shell. | In `(app)/layout.tsx`, read the first kickoff of the next open matchday and its freeze time (kickoff − 2 h, `getTeamFreezeTime`). Add a client `Countdown` in the shell header ("Prochain match dans 2 j 04 h", plus the freeze deadline), ticking every minute. | S |
| B2 | Public match page (§26.2, §27) | Partial: the match detail exists inside Ligue 1. | Compare with the Figma match frame. Add each player's primes and the event icons (same style as the player match history). Link every score box to it (profile history, rankings, club page). Consider a clean route `/ligue-1/matchs/[id]` that redirects there. | S–M |
| B3 | Quick player panel (§20.9) | Panel shows position, club, value, change and squad counts. No stats. | Add a small server action `getPlayerQuick(id)` (goals, assists, cards, last 5 scores with primes) that reuses `getPlayerProfile` data. Render it in `player-panel.tsx` with a "Voir la fiche" link. | S–M |
| B4 | Free unlimited transfers until the initial squad is validated (§6.2) | No "validated" state. | Add `squads.validated_at`. Until it is set, transfers are free (no quota, no tax). It is set by a "Valider mon équipe" button or automatically at the first freeze. **Ask the client which trigger.** | M |
| B5 | Mercato 24 h window and thaw run automatically (§7.5, §9.1) | Times are stored (Paramètres → Déroulé) but every phase change is manual. | Add a scheduler: a protected route `/api/cron/tick` (secret header), called every 5 min by Vercel Cron or Supabase `pg_cron`. It advances phases from the stored times (open Mercato → close after 24 h → execute → thaw), reusing the existing admin actions, and awards honours (A5). Every automatic step goes to the audit log. **Needs the hosting decision.** | M–L |
| B6 | Prediction UI (§12.6, §26.1, Remarques 2) | Pick turns green / red after the result; blue before. | Before the result, show the pick in black. After it, the pick is green or red and the real result is outlined. After kickoff, a tooltip says "Le pronostic ne peut plus être modifié". All in `prediction-choice.tsx` and `team.css`. | S |
| B7 | Transaction history with filters (§5, §20) | Partial: `/historique` exists, with no filters and no nav entry. | Add filters (type, matchday, period), "Mercato" wording, and a link from My Space or the profile. Needs the list of fields (PRD-OPEN). | S–M |
| B8 | Duplicate-account report (§18) | Managers list shows an "N liés" chip; the manager page has a "comptes liés" card. | Add an admin screen that groups accounts sharing an IP hash, with last-seen dates and links to ban or merge actions. Reuses the existing presence data. | S–M |
| B9 | Historical browser and full-closure trigger (§19.4) | Publish = distribute. No browser of past sheets or values. | Add an admin "Historique" screen (pick season and matchday, read-only sheets, values and settlements). Add a separate "Clôture complète" step after publish that locks the matchday against edits. | M |
| B10 | Chosen trophy in all rankings (§16.2) | Sidebar only. | Add `displayed_trophy` to `read_ranking_table`, and show the icon after the username in `ranking-table.tsx`. | S |
| B11 | Friends tab search (§17) | None. | Add a search input on the Friends tab and an `ilike` filter on username in `getFriends`. | S |
| B12 | Players: clean-sheets column, goalkeeper columns (§15.2) | `player_catalogue` already computes `clean_sheets`; no column shows it. | Add the column to the Performances view. When the position is GK, swap goals/assists for saves and clean sheets. Adjust the fixed grid widths in `players.css`. | S |
| B13 | Players' Mercato record in Hall of Fame (§16A) | Only the manager version exists. | PRD-OPEN (§24 item 23). Once decided, add one category to the A8 SQL function. | S |
| B14 | Remaining tooltips (§26.1) | HelpTip exists in all panels. Missing: the captain "used N/6" hover, the transfer-limit message, and the +/− meaning. | Add `HelpTip` / `title` text at those three spots. | S |

---

## 4. Partial items (C)

| ID | Item | Now (verified) | How to complete | Effort |
|---|---|---|---|---|
| C1 | Real value formula (§10.3) | Only the primes term moves the real value. Direct transfers apply ±10 000 (see C2). | PRD-OPEN (§10.5): confirm the `a`/`v` term, then implement it in the rules module and settlement. | — |
| C2 | Demand effect on direct transfers (§10.4) | Done in SQL (±20 k market / ±10 k real). | Confirm the amounts with the client. They move to Barèmes in A7. | — |
| C3 | Sidebar ranking window (§15.1, §20.4) | Top 3, then me and the next 2. | Top 3, a separator, then me with 2 above and 2 below. Change `sidebarWindow` in `(app)/layout.tsx`. | S |
| C4 | Sidebar "Mon effectif" (§15.2) | Shows wealth − budget (includes the blocked account). | Show the squad's current market value (sum of `marketfoot_value` of `squad_members`). | S |
| C5 | Admin console click-through (§19) | Built, never used with an admin session. | **You need to provide or approve an admin login.** Then do a scripted pass of every admin screen and action on the QA season, and fix what breaks. Correction is currently rollback + republish; document that flow. | M |
| C6 | Players / matches editing on an active season (§19.1–19.2) | Roster editing seen only on draft seasons. | Allow guarded edits on active seasons (no deletes once a player has stats or owners) and record them in the audit log. Covered by the C5 pass. | M |
| C7 | Responsive layout (§22) | 25 `@media` rules, none in `ranking.css`. Phone width never checked. | One pass per screen at 390 / 768 / 1024 px: shell (sidebar becomes a drawer), tables (horizontal scroll with a sticky first column), the pitch (scaled), panels (full-screen sheets). Use a screenshot fixture per breakpoint. | L |
| C8 | Terminology Mercado → Mercato (§2.1) | Still in the UI: `/historique` label, transfer manager "Ordres Mercado en attente" / "Ajouter un ordre Mercado", `transfer-panel.tsx`. | Replace the visible strings. Internal names (`mercado_*`) stay. | S |
| C9 | Profile season selector (§17) | A label (`profile-tabs.tsx:17`). | Make it a dropdown of seasons that sets `?season=` (the repository already accepts it). | S |
| C10 | My Space (§17) | Title maps to `bio`; consent and legal links not verified. | Check against the PRD and Figma, then add the legal / consent links and confirm the field mapping. | S |
| C11 | Player and match links everywhere (§26.2) | Player links in 3 files; match links in the club page and player history only. | Sweep: sidebar Top Achats/Ventes, rankings, transfer lists, profile history and the Ligue 1 rosters each get the player link (`/joueurs?player=`) and the match link. | S–M |

---

## 5. Decisions the client must make (D) — nothing gets built until answered

1. Year-1 value update and the initial-value formula (§10.2).
2. Replacement for the initial-budget formula (it is editable after A7, but not decided).
3. Bonus scales and the per-season cap (placeholder 4).
4. Tax tables (current 8/7/6 and 10/9/8 are provisional).
5. Negative prediction payout, and which gamers form the average (§12.5).
6. Ranking eligibility and tie-break (currently by gamer id).
7. Hat-trick and 8-saves bonus lines, and whether saves count for goalkeepers only.
8. Performance Index bar.
9. Phase names (Freeze / Fixing / Open).
10. Reset-account scope for rankings, trophies and history.
11. Mercato record under Managers or Players (§24 item 23, B13).
12. Transaction-history fields (B7).
13. **New:** deferred primes count for the original matchday or the payout day (A2).
14. **New:** what validates the initial squad, a button or the first freeze (B4).
15. **New:** should the latest matchday's history pitch be hidden from other managers? It shows roughly their current squad.
16. **New:** where the app is hosted, to choose the scheduler for B5 (Vercel Cron vs Supabase `pg_cron`).

---

## 6. Order of work

| Phase | Items | Why this order | Effort |
|---|---|---|---|
| 1. Money correctness | A1, A4, A7, A3 | Wrong money compounds every matchday. A4 and A7 share the `rule_num` helper. | ~8–10 days |
| 2. Rankings and honours | A6, A5, A8 | A5 depends on A1. A8 removes the truncation risk before the data grows. | ~6–7 days |
| 3. Postponed matches | A2 | Needs a new table and admin flow; only starts once settlement is stable. Blocked by question 13. | ~4–5 days |
| 4. Automation | B5 (+ A5 hooks) | Removes manual Mercato steps. Blocked by question 16. | ~3–4 days |
| 5. Gamer-facing gaps | B1, B2, B3, B6, B10, B11, B12, B14, C3, C4, C8, C9, C11 | Mostly small and independent; can run in parallel with phases 3–4. | ~7–9 days |
| 6. Admin sign-off | C5, C6, B8, B9, B7 | Needs the admin login. | ~8–11 days |
| 7. Responsive pass | C7 | Last, once screens stop changing. | ~4–5 days |
| — | B4, B13, C1, C2, C10 and section 5 | After the client answers. | — |

Total for what can be built now (phases 1–2 and 5–7): about 33–42 working days. Phases 3–4 add about 7–9 days once their questions are answered.

Each phase ends with the full test suite, migrations applied to the hosted test project through the pooler, screenshots of the changed screens, and an update of `PRD_GAP_ANALYSIS.md`.
