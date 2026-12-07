# MarketFoot completion plan

Date: 2026-12-06. This file replaces the plan of 2026-12-01. It lists only what is still open; what was finished is in section 1 and in `PRD_GAP_ANALYSIS.md` (audit of 2026-12-06).

**Inputs:**
- `MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` (v1.3 content). `MarketFoot_Game_Rules_v2.pdf` wins on any conflict.
- `PRD_GAP_ANALYSIS.md`. The IDs A1, B3, C8 … come from it.
- Client rounds: `CLIENT_FEEDBACK_NOV28_PLAN.md`, the Nov 29 follow-up, `ADMIN_FEEDBACK_NOV29_PLAN.md`, `PLAYER_PROFILE_GAP.md`, `RESPONSIVE_PLAN.md`, and the 6 Dec round (eight bonuses, migration 043).
- Play Store checklist: `GOOGLE_PLAY_PRIVACY_POLICY_PROMPT.md`, Part 9.
- Multi-agent run plan: `COMPLETION_WORKFLOW_PLAN.md`.

**Design source:** the Figma file `U4ePGYsS5Rv13Z28qFaRG0` through the figwright plugin (it must be open in Figma). Otherwise use the PNG exports in `UI/`. "No frame" means: reuse the existing tokens and components, then show the client.

**State on 2026-12-06:** `tsc` clean, rules tests 61/61. Database tests not run in the last audit (they write to the QA season, which now holds real L1 results); last recorded 13/13 on 29 Nov, so the tests added with migrations 036–043 need a run. Migrations 001–043 exist.

**Effort** (one developer): S ≈ ½–1 day · M ≈ 2–3 days · L ≈ 4–5 days.
**Done means:** rules tests, database tests, `tsc` and lint at baseline or better; migrations applied to the hosted test project through the pooler; each changed screen compared with its frame at 1440 px and 393 px; this file and `PRD_GAP_ANALYSIS.md` updated.

---

## 1. Done (summary)

| Period | What |
|---|---|
| Before 20 Nov | Core game, rankings, Hall of Fame, admin console, Barèmes in DB. |
| 20 Nov – 1 Dec | B3, B6, B10, C3, C6; client rounds of 28 and 29 Nov; admin remarks phases 1–5; defects A1, A3, A4, A5, A6, A7, A8 (migrations 036–042). |
| 2 – 6 Dec | Run 3a and 3b: B1, B2, B7, B11, B12, B14, C4, C8, C9, C10, C11, C12; responsive R1 and R4 (desktop 0 px difference); Figma pixel passes on players, Ligue 1 and team sheets; landing and login pages; eight-bonus list (043); 500 real players and real L1 J1–J13 loaded into the QA season. |

---

## 2. Open build items

| ID | Item | Plan | Frame | Effort | Blocked by |
|---|---|---|---|---|---|
| A2 | **Postponed matches pay nothing later** (PRD §13) | Table `deferred_player_effects`, one row per snapshot at settlement. Saisie action "Valider le match reporté" calling `settle_deferred_match`, plus rollback. "Prime différée" in the history. DB tests. | No frame | L | D13 |
| B4 | Free unlimited transfers until the initial squad is validated (§6.2) | `squads.validated_at` and the client's trigger. Until set: no quota, no tax. | `Select your player - Valid.png` | M | D14 |
| B5 | Mercato window, thaw and honours run automatically | `/api/cron/tick` (secret header) or `pg_cron`; advances phases from stored times; every step in the audit log. The PRD allows manual steps, so this is convenience. | — | M–L | D16 |
| B8 | Duplicate-account report | Admin screen grouping accounts by IP hash with last seen and ban / open links. | `UI/Admin/Managers List.png` style | S–M | — |
| B9 | Admin historical browser and "Clôture complète" | "Historique" screen (season and matchday → read-only sheets, values, settlements); a step that locks a matchday. | `UI/Admin` table frames | M | — |
| B13 | Players' Mercato record in Hall of Fame | One more category in the SQL function. | `Hall Of Fame@2x.png` | S | D11 |
| B15 | Admin dashboard to the Figma design | Rebuild when the frame arrives. | not exported | M | D17 |
| C1 | Real value formula (`a`/`v` term) | Apply once the client confirms. | — | — | D1 |
| C5 | Full admin click-through | Scripted pass of every admin action on the QA season (trophy upload, full Mercato cycle, reset, ban, delete, season create); fix what breaks; document the correction flow (rollback + republish). Do it on throwaway data and keep J1–J13 intact. | `UI/Admin/*` | M | — |

## 3. Checks still owed

| Item | What |
|---|---|
| T1 | Run the database tests (`npm run test:database`) on a copy or with a guard so the real J1–J13 results are not touched; run ESLint (target 0 errors, under 33 warnings). |
| R2 | Screenshot-check at 393 px the screens not yet seen and fix against their frames: Hall of Fame, My Settings, both player variants, the manager-profile tabs, club page. |
| R3 | Admin at 393 px and every screen at 768 px. No frame: standard responsive practice, show the client. |
| R4b | Repeat the desktop pixel comparison (must be 0) after R2 and R3, then confirm the responsive work is on `main`. |
| B2 | Missing goalkeeper glove icon asset on the match page. |
| B1 | Client confirmation of the countdown placement. |
| C10 | Re-check My Space field mapping against the Figma "My Settings" frame. |
| C11 | One full sweep for player and match links (sidebar Top Buys/Sells, rankings, transfer lists, history). |
| PRD | Update PRD §6.4 and §23 to the eight-bonus list (client, 6 Dec) so the document matches the product. |

## 4. Launch (L)

| ID | Item | Owner | Effort |
|---|---|---|---|
| L1 | Hosting decision; production Vercel project and environment variables. | Client + dev | S |
| L2 | Production Supabase project. Apply migrations 001–043 in order and run the database tests against a copy. | Dev | S–M |
| L3 | Google OAuth for production (`GOOGLE_OAUTH_SETUP.md`) and SMTP for confirmation emails. | Dev + client accounts | S |
| L4 | Load the real season: clubs, crests and shirts, players and Year 0 values, fixtures. The 500-player import and real results were done on the QA season only; repeat on production. | Client data + dev | M |
| L5 | Remove test data: QA seed, `seed-community`, "Zz Testplayer" / "Zz Secondtest", and confirm the `dev-preview` routes return 404 in production. | Dev | S |
| L6 | Play Store compliance: "J'accepte les CGU" checkbox at sign-up (not built); "Signaler" action on public profiles (not built); Terms and Privacy texts; independence disclaimer for club names. | Dev + legal text | M |
| L7 | Android build (TWA or Capacitor, INTERNET permission only), Data safety form, pre-confirmed reviewer account, 18+ rating, closed test (12 testers, 14 days if a personal developer account). | Dev + client | M + 14 days |
| L8 | Smoke test in production, error monitoring, database backups. | Dev | S |
| L9 | Housekeeping: lint at 0 errors, under 33 warnings; keep `.env.local` and the personal email in `scripts/live-system-test.ts` out of the repository. | Dev | S |

---

## 5. Decisions the client must make (D)

Nothing in the "Blocked by" column starts until it is answered.

1. Year-1 value update and the initial-value formula (§10.2) → C1.
2. ~~Initial-budget formula~~: answered 29 Nov (flat 100 M€).
3. Bonus scales and the per-season cap. The bonus list itself was settled on 6 Dec (eight bonuses); the scales and caps may still need confirming.
4. Tax tables (8/7/6 and 10/9/8 provisional); direct-transfer demand amounts.
5. Negative prediction payout, and which gamers form the average.
6. Ranking eligibility and tie-break (currently by gamer id).
7. Hat-trick and 8-saves bonus lines; whether saves count for goalkeepers only.
8. Performance Index bar.
9. Phase names (Freeze / Fixing / Open).
10. Reset-account scope for rankings, trophies and history.
11. Mercato record under Managers or Players → B13.
12. Transaction-history fields (the filters are built).
13. Deferred primes count for the original matchday or the payout day → A2.
14. What validates the initial squad: a button or the first freeze → B4.
15. Should the latest matchday's history pitch be hidden from other managers?
16. Hosting choice → B5, L1.
17. Figma frame for the admin Dashboard → B15.
18. Confirm the defaults for the admin plan questions 1–6: same scale on the bench, substitutes get appearance prime × PB, "Non joué" = 0 €.
19. Confirm the per-player primes table on the manager profile (29 Nov interpretation).
20. No real money or real-value prizes (Play gambling policy, L7). Age rating 18+?
21. **New:** dark theme sign-off (the switch exists; PRD marks it "to be decided").

---

## 6. Order of work

| Phase | Items | Why | Effort |
|---|---|---|---|
| 0. Send the D list to the client | D1–D21 | Unblocks A2, B4, B5, B13, B15, C1. | ½ d |
| 1. Verify | T1, C11, C10, B2 | Gets a trustworthy baseline before more changes. | 1–2 d |
| 2. Admin | C5, B8, B9 | Uses the QA admin login. | 6–8 d |
| 3. Responsive finish | R2, R3, R4b | After the admin screens stop changing. | 4–5 d |
| 4. Launch | L1–L9 | L1 and L4 need the client; L7 adds a 14-day closed test. | 6–9 d + 14 days |
| Blocked | A2, B4, B5, B13, B15, C1 | As soon as the D answers arrive. | 9–13 d |

**Total open:** about 18–24 working days for one developer, plus the blocked items (9–13 d) and the Play closed test. The multi-agent plan in `COMPLETION_WORKFLOW_PLAN.md` can run phases 2–3 in parallel; its run numbering predates runs 3a/3b, so check it before reuse.
