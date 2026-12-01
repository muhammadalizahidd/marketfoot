# MarketFoot completion plan

Date: 2026-12-01. This file replaces the plan of 2026-11-20.

**Inputs:**
- `MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` (v1.3 content). `MarketFoot_Game_Rules_v2.pdf` wins on any conflict.
- `PRD_GAP_ANALYSIS.md` (audit of 2026-11-15). The IDs A1, B3, C8 … come from it.
- The client rounds since then:
  - `CLIENT_FEEDBACK_NOV28_PLAN.md`;
  - the Nov 29 client follow-up;
  - `ADMIN_FEEDBACK_NOV29_PLAN.md`;
  - `PLAYER_PROFILE_GAP.md`;
  - `RESPONSIVE_PLAN.md`.
- The Play Store checklist: `GOOGLE_PLAY_PRIVACY_POLICY_PROMPT.md`, Part 9.

**Design source:** the Figma file `U4ePGYsS5Rv13Z28qFaRG0`, read through the figwright plugin. When the plugin is not connected, use the PNG exports in `UI/`. The frame for each item is named in the **Frame** column. "No frame" means: reuse the existing tokens and components, then show the client.

Every status below was re-checked in the code on 2026-12-01. On that date `tsc` was clean and the rules tests passed 39/39. The database tests were not run that day; the last recorded result is 13/13 on 2026-11-29.

**Effort** (one developer): S ≈ ½–1 day · M ≈ 2–3 days · L ≈ 4–5 days.
**Done means:**
- the rules tests, database tests, `tsc` and lint are at baseline or better;
- the migrations are applied to the hosted test project through the pooler;
- each changed screen has a screenshot compared with its frame at 1440 px, plus 393 px once the responsive work is merged;
- this file and `PRD_GAP_ANALYSIS.md` are updated.

---

## 1. Done since 2026-11-20

| ID | Item | Evidence |
|---|---|---|
| B3 | Quick player panel with stats | `player-panel.tsx` loads `getPlayerQuick`. "Voir la fiche" goes to the full profile. |
| B6 | Prediction states | The pick is blue before the result. After it, the pick turns green or red and the real result shows in black (`prediction-choice.tsx`, 28 Nov). |
| B10 | Chosen trophy in rankings | Shown in the sidebar and in /classements. When none is chosen, the best trophy is shown (`getDisplayedTrophies`, 29 Nov). |
| C3 | Sidebar ranking window | Top 5, a "···" gap row, then the manager with 2 above and 2 below. This replaced the old "top 3" spec at the client's request. |
| C6 | Roster edits on an active season | Migration 035: an owned player may change club, and `marketfoot_value` can be edited again. |
| — | Client round of 28 Nov | Radius, padding and ink tokens; "Effectif" = number of owning squads; matchday cards with tied ranks (migration 034). |
| — | Client round of 29 Nov | Real transfer filters, panel insets, player banner in the transfer panel, primes table for the owner only. |
| — | Admin remarks of 29 Nov, phases 1–5 | Saisie, match sheet, season pages, manager profile, transfer cancel. Figma barèmes with PH/PB weighting by playing time, a flat 100 M€ starting budget, and 150 k€ per correct prediction. |
| B1, C4 | Countdown and sidebar squad value (run 3a, 2 Dec) | `countdown.tsx` in the desktop menu and the mobile header; "Mon effectif" = sum of the squad's `marketfoot_value`. The countdown's placement has no frame, so the client must confirm it. |
| B2, C11 | Public match page (run 3a) | Rebuilt to the "Ligue 1 - Results page" frame; `/ligue-1/matchs/[id]` redirects to it; score boxes, club and player names are links. Open: the goalkeeper glove icon asset is missing; minutes shown for incoming substitutes. |
| B12, C12 | CS / GK columns, stored primes (run 3a) | The Performances view has a CS column, and the GK filter swaps in saves and CS. The player profile reads the settled primes from `player_value_history`. |
| B11, C9, C10, B7 | Profile and My Space (run 3a) | Friends search (`?q=`), a real season dropdown, legal links in My Space, `/historique` filters (type, matchday, last 7/30/90 days) and links to it. |
| B14, C8 | Tooltips and wording (run 3a) | Captain N/6, quota 4/4 and +/− tooltips; no visible "Mercado" left. |
| R1, R4 | Responsive committed and checked | Desktop pixel comparison of 27 pages, main vs the responsive tip: 0 px difference except the "last login" timestamps (data). |
| — | Player profile of 22 Nov | 9-tile stat strip, value chart with a "Mon achat" marker, Effectifs column on the club page. |

---

## 2. Confirmed defects (A): fix first

| ID | Defect | Now (verified 1 Dec) | Plan | Effort |
|---|---|---|---|---|
| A1 | **Done 1 Dec** (migration 036). ~~Bench players credit the Budget~~ | `settlement-service.ts:88` adds `budgetDelta` from every snapshot, starters and bench alike. The comment at `src/rules/settlement.ts:27` says "the split happens downstream", but no downstream code does it. | In `calculateSettlementEffect`, when `!isStarter`: keep `gamerEffect` (the bench prime), set both deltas to 0, and flag the row `bench: true`. Then `commit_matchday_settlement` sums money from starter rows only. Relax the `budget + locked = earnings` check for bench rows. Rollback needs no change. Add a rules test and a database test (a bench player who scores leaves `gamer_finances` unchanged). | M |
| A4 | **Done 1 Dec** (037): STALE_* on mismatch, one retry with fresh Barèmes. ~~Tax and commission trusted from the app~~ | Both RPCs only check `p_tax >= 0`. | Add `public.rule_num(path)` (reads `rules_settings`, with the code defaults) and `public.transfer_tax(value, in_window)`. In `complete_direct_transfer` and `submit_mercado_order`, recompute both and raise `STALE_TRANSFER` / `STALE_ORDER` on a mismatch. Add a database test with a tampered tax. | M |
| A7 | **Done 1 Dec** (037). The free-transfer demand reuses Impact achat / vente, and old test accounts keep their old budget (both decided 1 Dec). A trigger enforces the live floor; a cancel reverses the amounts stored at transfer time. ~~Hard-coded values bypass Barèmes~~ | The starting budget is now a flat 100 M€ (29 Nov). These are still literals in SQL and TypeScript: the 500 000 floor (also the minimum in `roster-adder.tsx` and `season-actions.ts`), ±20 000 / ±10 000 demand, and the Mercato step. | Add the keys `market.valueFloor`, `market.directDemandMarket`, `market.directDemandReal`, `market.mercatoDemandStep` and `budget.initial`. Read them with `rule_num()` in SQL and `getRulesSettings()` in TypeScript. Show them in Barèmes → Général, using the layout of the `Baremes - General.png` frame. | M |
| A3 | **Done 1 Dec** (038): the activation is stored as a matchday number, and no captaincy is counted while held back. ~~Squad built while frozen is not held back~~ | `activation_matchday_id` is written and never read. | Skip those squads when snapshots are taken. On My Team, show "Ton équipe jouera à partir de la journée N". Add a database test. **Frame:** `UI/My Team and Navigation Components/Negative scenario Compo.png` (message style). | S–M |
| A6 | **Done 1 Dec** (039). Arrows use the same period; speculation compares with p_day − 1; Palmarès compares with the previous settlement. ~~Rank-change arrows wrong for half-season periods~~ | `read_ranking_table` compares with `p_day - 1` (migration 030), and the half-season bounds are ignored. Palmarès has no arrow. | Compute the previous rank within the same period, and show no arrow on the first day of a half. For Palmarès, take the previous rank from honours points as of the previous settlement. Add a database test with 3 settled days. | S–M |
| A5 | **Done 1 Dec** (041). Honours are awarded per settlement and after the first half (J17); rollback removes them; the matchday cards read the stored rows. Season rows have no settlement_id, so they survive a rollback made after "Terminer la saison". ~~Honours awarded only at season end~~ | Only `award_season_honours` exists (migration 020/021). Matchday points are computed live by `read_matchday_cards`. | Split it into `award_matchday_honours(settlement)` and `award_period_honours(season, 'first'\|'season')`, made idempotent. Call them from the settlement commit and when the last first-half matchday settles. Rollback removes them. Primes honours count starters only. Add database tests. | M |
| A8 | **Done 1 Dec** (040, 042). Everything is aggregated in SQL. Joueurs → Performances now counts one value per player per matchday, owned or not (decision 1 Dec). ~~Hall of Fame reads silently truncated~~ | `hall-of-fame-repository.ts` uses `.limit(100000/50000/20000)`, and the API row cap (1 000 by default) applies on top. | Move the aggregation into one SQL function, `hall_of_fame(p_scope)`. The repository becomes one RPC call. Test it with more than 1 000 rows (`seed-community`). **Frame:** `UI/Hall of Fame/*` (no visual change). | M |
| A2 | **Postponed matches pay nothing later** | Postponed players are skipped and counted, and nothing is paid. | Add a table `deferred_player_effects`. Write one row per snapshot at settlement. Add a Saisie action "Valider le match reporté", which calls `settle_deferred_match`, plus its rollback. Show "Prime différée" in the history. **Blocked by D13.** No frame. | L |

---

## 3. Missing features (B)

| ID | Item | Now | Plan | Frame | Effort |
|---|---|---|---|---|---|
| B1 | "Next match in…" countdown | Missing. | In `(app)/layout.tsx`, read the next kickoff and the freeze time (kickoff − 2 h). Add a `Countdown` client component that ticks every minute. | `Top Menu.png`; Figma header. No exact frame, so confirm placement. | S |
| B2 | Public match page | Exists only inside `/ligue-1?view=results&match=`. | Add per-player primes and event icons. Link every score box to it. Add the clean route `/ligue-1/matchs/[id]`. | `Ligue 1 - Results page.jpg`; Figma match frame (screen map §). | S–M |
| B4 | Free unlimited transfers until the initial squad is validated | Missing. | Add `squads.validated_at` and the trigger chosen by the client. Until it is set: no quota and no tax. **Blocked by D14.** | `Select your player - Valid.png` | M |
| B5 | Mercato window, thaw and honours run automatically | Every step is manual. | Add `/api/cron/tick` (secret header) or `pg_cron`. It advances phases from the stored times and writes every step to the audit log. **Blocked by D16.** | — | M–L |
| B7 | Transaction history with filters | `/historique` has no filters and no navigation link. | Add filters (type, matchday, period), "Mercato" wording, and a link from My Space and the profile. Fields are D12. | No frame: reuse the history table style. | S–M |
| B8 | Duplicate-account report | Only a "Comptes liés" card per manager. | Add an admin screen that groups accounts by IP hash, with last seen and ban / open links. | `UI/Admin/Managers List.png` style. | S–M |
| B9 | Historical browser and full-closure step | Missing. | Add an admin "Historique" screen (season and matchday → read-only sheets, values, settlements). Add a "Clôture complète" step that locks a matchday. | `UI/Admin` table frames. | M |
| B11 | Search in the friends list | Only add-by-exact-username (`add-friend.tsx`). | Add a filter input on the Amis tab and an `ilike` filter in `getFriends`. | Figma "Amis"; `UI/Responsiveness/Manager form - Amis.png`. | S |
| B12 | Clean-sheets column and goalkeeper columns | A saves column exists; there is no clean-sheets column. | Show `clean_sheets` from `player_catalogue`. When the position is GK, swap goals and assists for saves and clean sheets. | `Player Table - 1…4@2x.png` | S |
| B13 | Players' Mercato record in Hall of Fame | Only the managers' version exists. | One more category in the A8 function. **Blocked by D11.** | `Hall Of Fame@2x.png` | S |
| B14 | Remaining tooltips | `HelpTip` exists in the panels. | Add the captain "used N/6" hover, the transfer-limit message and the meaning of +/−. | `Help captain.png`, `Help transferts.png`, `Hover player no transfert.png` | S |
| B15 | **New:** admin Dashboard to the Figma design | The old dashboard is still in place. | Rebuild it when the frame arrives. **Blocked by D17.** | Not yet exported. | M |

---

## 4. Partial items (C)

| ID | Item | Now | Plan | Frame | Effort |
|---|---|---|---|---|---|
| C1 | Real value formula (`a`/`v` term) | Only the primes term moves the value. | **Blocked by D1.** | — | — |
| C2 | Demand on direct transfers | ±20 k market / ±10 k real, applied in SQL. | Amounts to be confirmed (D4). They move to Barèmes in A7. | — | — |
| C4 | Sidebar "Mon effectif" | Uses `total_wealth` from the ranking snapshot. | Show the sum of `marketfoot_value` over the squad's players. | Figma sidebar | S |
| C5 | Full admin click-through | The QA admin login exists, and the screens were checked on 29 Nov. Never clicked through: the trophy image upload, the full Mercato cycle, reset, ban and delete. | Run a scripted pass of every admin action on the QA season and fix what breaks. Document the correction flow (rollback + republish). | `UI/Admin/*` | M |
| C7 | Responsive layout | Built on the `responsive` branch (uncommitted). Checked: team sheets, players, filters, ranking, Ligue 1. | See R1–R4. | `UI/Responsiveness*` | — |
| C8 | Mercado → Mercato in the UI | Still in `transfer-manager.tsx:490,547` and `transfer-panel.tsx`. | Change the visible strings only. Internal names (`mercado_*`) stay. | — | S |
| C9 | Profile season selector | A label (`profile-tabs.tsx:17`). | A dropdown of seasons that sets `?season=`. | `Navigation My Page.png` | S |
| C10 | My Space legal links and consent | `/legal/[slug]` exists, and account deletion exists in My Space. | Check the field mapping and links against the Figma "My Settings" frame. | `UI/Responsiveness/My Settings.png` + desktop frame | S |
| C11 | Player and match links everywhere | Player links in 5 files. | Sweep the sidebar Top Achats/Ventes, rankings, transfer lists and history for player and match links. | — | S–M |
| C12 | **New:** past-match primes recomputed with the current barème | The per-match list on the player profile uses today's scale. Settled totals do not change. | Read the stored settlement rows instead of recomputing. | — | S |

---

## 5. Responsive (R)

The mobile design is a new shell (blue header, bottom bar, bottom sheets). The details are in `RESPONSIVE_PLAN.md`. Desktop (≥ 1100 px) must not change by a single pixel.

| ID | Item | Effort |
|---|---|---|
| R1 | Commit the current `responsive` work in phases and take the desktop baseline. | S |
| R2 | Screenshot-check the screens not yet seen at 393 px and fix them against their frames: Ligue 1 results, club, player (both variants), the three manager-profile tabs, Hall of Fame, My Settings. | M |
| R3 | Admin at 393 px and every screen at 768 px. There is no frame for these: follow standard responsive practice and show the client. | M |
| R4 | Desktop pixel comparison of every page at 1500 px against the baseline: the difference must be 0. Then merge to `main`. | S |

---

## 6. Launch (L)

| ID | Item | Owner | Effort |
|---|---|---|---|
| L1 | Hosting decision; production Vercel project and environment variables. | Client + dev | S |
| L2 | Production Supabase project. Apply migrations 001–035+ in order and run the database tests against a copy of it. | Dev | S–M |
| L3 | Google OAuth for production (`GOOGLE_OAUTH_SETUP.md`), plus SMTP for confirmation emails. | Dev + client accounts | S |
| L4 | Load the real season: clubs, crests and shirts, players and Year 0 values, fixtures. Barèmes are taken from the defaults. | Client data + dev | M |
| L5 | Remove test data: the QA seed (`qa-seed.ts --reset`), `seed-community`, the "Zz Testplayer" and "Zz Secondtest" rows, and the `dev-preview` routes (already 404 in production; confirm it). | Dev | S |
| L6 | Play Store compliance: "J'accepte les CGU" checkbox at sign-up; "Signaler" action on public profiles; Terms and Privacy texts; an independence disclaimer for club names. | Dev + legal text | M |
| L7 | Android build (TWA or Capacitor wrapper, INTERNET permission only), Data safety form, pre-confirmed reviewer account, 18+ rating, closed test (12 testers, 14 days, if it is a personal developer account). | Dev + client | M + 14 days |
| L8 | Smoke test in production, error monitoring, database backups. | Dev | S |
| L9 | Housekeeping: get to 0 lint errors and below 33 warnings; keep `.env.local` and the personal email in `scripts/live-system-test.ts` out of the repository. | Dev | S |

---

## 7. Decisions the client must make (D)

Nothing in the "Blocked by" column above starts until it is answered.

1. Year-1 value update and the initial-value formula (§10.2) → C1.
2. ~~Initial-budget formula~~: answered on 29 Nov (flat 100 M€).
3. Bonus scales and the per-season cap (placeholder 4).
4. Tax tables (8/7/6 and 10/9/8 are provisional); direct-transfer demand amounts (C2).
5. Negative prediction payout, and which gamers form the average.
6. Ranking eligibility and tie-break (currently by gamer id).
7. Hat-trick and 8-saves bonus lines; whether saves count for goalkeepers only.
8. Performance Index bar.
9. Phase names (Freeze / Fixing / Open).
10. Reset-account scope for rankings, trophies and history.
11. Mercato record under Managers or Players → B13.
12. Transaction-history fields → B7.
13. Deferred primes count for the original matchday or the payout day → A2.
14. What validates the initial squad: a button or the first freeze → B4.
15. Should the latest matchday's history pitch be hidden from other managers?
16. Hosting choice → B5, L1.
17. **New:** Figma frame for the admin Dashboard → B15.
18. **New:** confirm the defaults used for the admin plan questions 1–6: same scale on the bench, substitutes get appearance prime × PB, "Non joué" = 0 €.
19. **New:** confirm the per-player primes table on the manager profile (29 Nov interpretation).
20. **New:** no real money or real-value prizes (needed for the Play gambling policy, L7). Age rating 18+?

---

## 8. Order of work

| Phase | Items | Why | Effort |
|---|---|---|---|
| 0. Housekeeping | R1, baseline screenshots and tests, send D to the client | Gives a clean base for everything else. | 1 d |
| 1. Money correctness | A1 → A4 + A7 (shared `rule_num`) → A3 | Wrong money compounds every matchday. | 8–10 d |
| 2. Rankings and honours | A6, A8 (parallel), then A5 | A5 needs A1. | 6–7 d |
| 3. Gamer-facing gaps | B1, B2, B11, B12, B14, C4, C8, C9, C10, C11, C12 | Small and independent: run in parallel. | 6–8 d |
| 4. Admin | C5, B8, B9, B7 | Uses the QA admin login. | 6–8 d |
| 5. Responsive finish | R2, R3, R4 | After phases 3–4 stop changing screens. | 4–5 d |
| 6. Launch | L1–L9 | L1 and L4 need the client. | 6–9 d + 14-day closed test |
| Blocked | A2, B4, B5, B13, B15, C1 | As soon as the D answers arrive. | 9–13 d |

**Total:** about 37–48 working days for one developer, plus the blocked items and the Play closed test. The multi-agent plan in `COMPLETION_WORKFLOW_PLAN.md` runs phases 2–5 partly in parallel.
