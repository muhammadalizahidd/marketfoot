# Admin portal remarks, 29 Nov 2026: implementation plan

The source is the client's admin remark list (8 sections). The visual reference is `UI/Admin/*.png`. All UI text stays in French. The client said §5 Transfer window, §6 Managers list and §8 Settings are "OK": they are not touched, except where a shared component they use changes (noted below).

The plan is ordered by risk. Low-risk display fixes come first. The scoring-model change (§7), which affects money, comes last, behind its own tests.

---

## 0. How we make sure nothing breaks

These rules apply to every phase.

1. **Branch and small commits.** Work on a `admin-feedback-nov29` branch, with one commit per phase so any phase can be reverted alone.
2. **Baseline first.** Before any change, run `npm run typecheck`, `npm run lint`, `npm run test:rules` and `npm run test:database`, and record the results. A phase is done only when all four are back to the baseline, with no new failures and no new lint warnings.
3. **Screens checked as admin.** Every touched admin screen is screenshotted with the QA admin account (`CREDS=.figma-cache/qa-admin-credentials.json node .figma-cache/authshot.mjs …`) and compared with its `UI/Admin` frame.
4. **Player side checked too.** Phases that touch shared data (club names, player clubs, barèmes) also re-check the player-facing screens they feed: Mon équipe, Transferts, Joueurs, Ligue 1, Classements and the manager profile.
5. **Database changes are additive only.** New columns or settings keys and relaxed guards are allowed. Nothing is dropped and no existing row is rewritten. Each migration is applied to the hosted test project through the pooler (`node .figma-cache/apply.mjs`) and is idempotent (`if not exists`, `create or replace`).
6. **Past money is never recomputed.** Settled matchdays keep their stored effects, and a rollback reverses the stored rows, not a recalculation. Phase 5 adds a test that proves a rollback after the barème change restores budgets to the cent.
7. **Every admin write stays guarded and audited.** That means `requireAdmin()` plus an `audit(...)` entry, same as today.

---

## Phase 1: data-entry screen (§3 "Saisie")

Files: `src/app/admin/saisie/page.tsx`, `src/app/admin/admin.css`.

| # | Remark | Change |
|---|---|---|
| 1.1 | What is the "Règlements" button for? | **Answer for the client:** it opens the settlement screen (`/admin/saisie/publication`), where a closed matchday's earnings are reviewed, then booked (budgets, locked accounts, player values), and rolled back if needed. Proposal: keep it, but rename it **"Règlements des journées"**. *(Or remove it from this screen and leave it in the dashboard "À traiter" card, if the client prefers.)* |
| 1.2 | "Afficher" is unnecessary | The season `<select>` becomes an auto-submitting form, using the `AutoSubmitForm` already used on the Saison list. The button is removed. A `<noscript>` button is kept for no-JS. |
| 1.3 | Remove "open" next to "Matchs" | Remove the status `Chip` from the card title. The matchday state stays visible through the day-grid colours and the Publier button label. |
| 1.4 | Club names "Toulouse – Le Mans", not "Toulouse FC – Le Mans FC" | Show `clubShortName()` (`src/lib/names.ts`, same names as the Ligue 1 ranking page) in both team dropdowns. **Display only:** the stored club names are not changed (§1 of the remarks: the client renames clubs himself if he wants). |
| 1.5 | Past matchdays: blue background | A matchday whose matches are all played becomes blue (`--ad-blue`, white text). The current matchday stays green and future ones stay grey. Today's red "todo" colour goes. |
| 1.6 | Remove the red dots | Remove the `ad-dot` span from each match row (and its CSS). |
| 1.7 | "Validé": white on green | Move the inline style to a class, `.ad-sheet-btn--ok` (green background, white text). |
| 1.8 | "Saisir": blue text, white background, blue outline | `.ad-sheet-btn--todo`. The disabled "Saisir" (match not started) keeps the same outline at 35 % opacity. |
| 1.9 | "Erreur": red background | **New computed state; no database change.** A sheet is in error when it is saved (draft or validated) and its goals don't add up to the score, i.e. a team's goals ≠ its players' goals + the opponent's own goals. The state is computed when the page loads. *To confirm with the client: is this the meaning of "Erreur"?* |

**Risk:** display only. **Check:** screenshot `/admin/saisie` for a past, the current and a future matchday.

## Phase 2: match sheet (§3 "Feuille de match")

Files: `src/app/admin/saisie/[day]/[match]/page.tsx`, `src/features/admin/match-sheet.tsx`, `admin.css`, `public/images/admin/events/*`.

| # | Remark | Change |
|---|---|---|
| 2.1 | Short club names in the header score cards | Use `clubShortName()` in the match strip, the score block and the breadcrumb ("Lille-Toulouse"). |
| 2.2 | Correct event icons | Replace the emoji with the Figma icons: ball (goal), boot (assist), green net (penalty scored), red ball (own goal), red net (penalty missed), yellow card, red card, glove (saves). They are exported as SVG/PNG from the frame `Saisie feuille de match.png`; if a crop is not clean enough, the Figma export is asked for. |
| 2.3 | Same table design (grey header, vertical padding) | Apply the frame's table style: grey `#f4f4f4` header row, 56px rows, centred plain numbers (the editable inputs are styled borderless until focused). |
| 2.4 | Player names on one line (home team) | `white-space: nowrap` plus ellipsis on the name cell, with a fixed column width. |
| 2.5 | Remove the "T" (starter) column | Each team table gets two sections, as in the frame: **Titulaires**, then **Remplaçants**. Each section has its own "Ajouter un joueur", and a player moves between them with a small menu on the row. The `started` value saved to the database is unchanged: it is just set by the section instead of a checkbox. |
| 2.6 | What is the stopwatch column for? | **Answer for the client:** it counts goals scored in added time. Only the **Fergie Time** bonus uses it ("a player in your line-up scores in added time"). Proposal: keep it with a clearer icon and tooltip. If the client drops Fergie Time from the bonus list, the column goes with it. *(Question to the client.)* |

**Risk:** the sheet writes to `player_match_stats`, which feeds settlement. The form field names (`s.<id>.<field>`) and `saveMatchSheet` stay the same. **Check:** open a validated sheet, save it unchanged, and confirm that `player_match_stats` is identical before and after (row-by-row diff with a read query).

## Phase 3: Season (§4)

Files: `src/app/admin/saison/page.tsx`, `src/app/admin/saison/[id]/page.tsx`, `src/features/admin/{season-actions.ts,roster-adder.tsx,season-create-modal.tsx}`, `src/components/admin/client.tsx`, `admin.css`, new migration.

| # | Remark | Change |
|---|---|---|
| 3.1 | Remove the eye icon (the name is clickable) | Delete the `Eye` link in the table row. |
| 3.2 | Delete confirmation not fully visible | **Cause found:** the dialog is rendered inside a table cell styled `white-space: nowrap`, so the message stays on one line and overflows the 380px dialog. Fix: `.ad-dialog { white-space: normal; text-align: left }`. This also fixes every other confirm dialog placed in a table (Managers, Mercato), with no other change there. |
| 3.3 | The four rectangles at the top of the season page are not needed | Remove the `PhaseStepper` (Création / En attente / En cours / Terminée). The status chip next to the title stays. |
| 3.4 | "Ajouter un joueur" at the very top of the menu | In `RosterAdder`, put the "Ajouter un nouveau joueur" entry first, as in frame `Frame 480965943`. |
| 3.5 | "Ajouter une équipe" at the very top of the menu | Same in `SearchPicker` ("Ajouter une nouvelle équipe" first, frame `Frame 2609214`). |
| 3.6 | Renaming one team renames them all | **Likely cause:** the team form uses uncontrolled `defaultValue` inputs and is not re-created when another team is selected. After renaming team A and clicking team B, the field still shows A's new name, and saving writes it to B. Fix: `key={selected.id}` on the team form and on the roster form. To confirm by reproducing it first (rename A → open B → check the field). |
| 3.7 | Can't add a player | Reproduce with the QA admin first, on both paths (existing player; new player "Ajouter un nouveau joueur « … »"). Suspects, in order: (a) the hidden `newName` input is cleared before the action reads it; (b) the `players` insert is missing a required column (the insert sets `vm_value`/`marketfoot_value` only); (c) the picker closes on blur before the click registers. The error text shown by `<Feedback>` will tell which. A regression test goes in `tests/admin/settings-seasons.test.ts`. |
| 3.8 | Change a player's club even if managers own him | Migration `…_admin_owned_player_club.sql`: `create or replace admin_edit_resource` keeps the `OWNED_PLAYER_REASSIGNMENT_REQUIRES_REVIEW` guard for **position** changes only, so club changes are allowed. Why this is safe: past matchdays use the club stored in `matchday_squad_snapshots` (frozen at the time), so history and settlements don't move. **Side effect to accept:** a manager can end up with 5 players from the same club after an admin move. The 4-per-club rule is checked on transfers, so the manager just can't buy more from that club. *(Question to the client: is that OK, or should the move be refused when it would break the limit?)* The admin sees a warning listing how many squads own the player. |
| 3.9 | "Créer une saison": design is incorrect | Rebuild the modal on the three frames (`Create New Season*.png`): 2-column team grid with crest, checkbox and green background when selected; "N équipes sélectionnées" in green; the "Reprendre les équipes / effectifs / valeur" checkboxes beside the season dropdown; the value dropdown shown only when squads are copied; disabled "Créer" until 2 teams; "Ajouter une équipe" search field at the bottom-right of the grid. The `createSeason` action and its field names stay as they are. |

**Risk:** 3.8 changes a database guard. **Check:** move an owned player to another club, then confirm (1) his owners still have him, (2) the Transferts page and Mon équipe show the new club, (3) a past matchday's history still shows the old club. 3.6 and 3.7 are checked on the test DB with a throw-away season, which is deleted afterwards.

**Club renaming safety (related to §1 of the remarks):** jersey, club-code and short-name lookups match on part of the club name, so "Toulouse FC" → "Toulouse" keeps working. One gap: **"Paris Saint-Germain" → "Paris SG"** would lose the PSG shirt and code. Add `"paris sg"` to `jersey-map.ts` and `club-codes.ts` before the client renames anything.

## Phase 4: Manager profile (§6)

File: `src/app/admin/managers/[id]/page.tsx`, `admin.css`.

| # | Remark | Change |
|---|---|---|
| 4.1 | "Équipe" card: matchday selector on the far right, vertically centred with the title | Card header becomes a flex row with `justify-content: space-between; align-items: center`. |
| 4.2 | "Profil" card as tall as the two cards on its right | The left column uses `align-items: stretch` and the Profil card fills it (`height: 100%`), so it ends level with "Comptes liés". |
| 4.3 | Cancel a transfer | Add an "Annuler" button (with confirmation) to each row of the Transferts card. It reuses the actions the Mercato screen already uses: `cancelFreeTransfer` (completed free transfers) and `cancelMercadoOrderAdmin` (pending Mercato orders). Executed Mercato orders are not cancellable one by one; they go through the Mercato rollback, and the row says so. |

**Risk:** 4.3 reuses actions already tested in `tests/admin/mercato-transfers.test.ts`. **Check:** cancel a free transfer on the QA manager, then confirm that the squad, budget and transfer count are restored.

## Phase 5: Barèmes / scoring (§7). The only phase that changes money.

Files: `src/rules/{settings.ts,earnings.ts,settlement.ts,predictions.ts,budget.ts,honours.ts}`, `src/services/settlements/settlement-service.ts`, `src/app/admin/baremes/page.tsx`, `src/features/admin/baremes-actions.ts`, `src/features/admin/match-sheet.tsx`, `src/data/repositories/player-profile-repository.ts`, tests.

This **reverses decisions taken in `docs/ADMIN_BUILD_PLAN.md` §3** (conflicts #2, #4, #5, #6), where the PRD won over the mock-ups. The client now explicitly asks for Figma.

### 5.1 General tab (Figma "Barèmes – Général")

| Setting | Today | New |
|---|---|---|
| Starting budget | Formula `AVG × 19 × 0.8 + days × 0.02` | **Flat amount**, default **100 000 000 €** (`budget.initial`). `calculateInitialBudget()` returns it; onboarding is unchanged otherwise. |
| Share of primes to budget | 70 % | Unchanged (70 %). |
| Share of predictions to budget | Same 70 % as primes | **New separate setting**, `predictions.shareToBudgetPct` (default 70 %). |
| Share of the locked account | Shown as "100 − share" | Shown as an editable field; it must equal 100 − the share (validated on save). |
| Predictions | Formula `((0.008x³ + 8x + 400) × 1200)`, ±2 M€ | **One flat reward per correct prediction**, default **150 000 €**. `earnings = correct × reward` and is never negative. Result %, average % and the prediction rankings are still computed (they are shown on the player side). |

### 5.2 Primes tab (Figma "Barèmes – Primes")

**New model: one amount per position, weighted by playing time.**

- Weighting by minute band: 0–10 / 10–20 / … / 80–90 / ≥ 90.
  - **High (PH):** ×1.9 → ×1.0.
  - **Low (PB):** ×0.1 → ×1.0.
  - Both rows are editable.
- **PH** (more reward the less the player played): goal, penalty scored, assist, yellow card, red card, penalty missed, own goal.
- **PB** (proportional to time played): starter (appearance), clean sheet, team result, goals conceded.
- **Not weighted:** goalkeeper saves, 3-goal bonus, 8-save bonus.
- **New primes:**
  - **3-goal bonus**: ≥ 3 goals in the match, default 100 000 €.
  - **8-save bonus**: ≥ 8 saves in the match, default 100 000 €.
- **Removed:** "Remplacé en cours de match". The `substituted` key is kept in stored settings but no longer read, so old rows still parse.
- **Figma default values:**
  - Starter 80 k€.
  - Goal 250/210/180/150 k€.
  - Penalty 100 k€.
  - Assist 210/180/150/120 k€.
  - Clean sheet 100/100/50/20 k€.
  - Saves 15 k€.
  - Yellow −80/−40/−60/−80 k€.
  - Red −150 k€.
  - Missed penalty −100 k€.
  - Own goal −100 k€.
  - −10 k€ per goal conceded.
  - Team result 130/80/30/−20/−70/−120 k€.

**Golden test (the client's example):** O. Dembélé (FW), starter, 62 min, scores, PSG win 1–0 at home → (80 000 × 0.7) + (150 000 × 1.3) + (80 000 × 0.7) + (20 000 × 0.7) = 56 000 + 195 000 + 56 000 + 14 000 = **321 000 €**. This becomes a test in `tests/rules/settlement.test.ts`.

> The client wrote "150 × 1.3". We read it as 150 000 €, the attacker's goal prime in Figma.

**How the change is kept safe:**
- One function, `calculatePlayerMatchEffect`, is the only place the scale is applied. The match-sheet live "Primes" column, the settlement and the player-profile breakdown (`explainPlayerMatchEffect`) all call it. The existing test "breakdown lines add up to the total" keeps them in sync.
- The settings schema gets a new `primes` shape. `mergeWithDefaults()` already falls back to defaults for any stored key with the wrong shape, so the stored row cannot crash parsing. A one-off migration also writes the Figma values into `rules_settings` as a **new version** (history kept), so "restore" can go back.
- Settled matchdays are not recomputed (stored effects). New tests:
  - (a) roll back a matchday settled under the old scale and confirm budgets return to the cent;
  - (b) settle a matchday under the new scale and confirm budget + locked = gross for every row.
- Player market values come from the same primes (`playerValues`), so values will move differently from now on. That is expected; the client should know.

### 5.3 Palmarès tab: trophy images (§7 "Honours")

- Show each category's trophy image beside its column header (General, Phase aller, Primes, Pronos, Journée primes, Journée pronos), using the band images the player side already uses (`/images/trophies/<category>-<band>.png`).
- "Changer l'image" uploads to a new public storage bucket, `trophies`, in the same way as club crests (`saveClub`). It is saved as an override map in `rules_settings` (`honours.images`).
- `trophyImage()` (`src/rules/honours.ts`) reads the override first, so the sidebar card, Classements and the Palmarès page all show the new image without further changes.
- The Figma Palmarès frame still holds placeholder rows (prime events), so the live rank-band points table stays as it is.

### 5.4 What changes for players (to tell the client)

- New managers get 100 M€ instead of the formula budget. Existing managers keep their budget.
- From the next settlement, primes follow the new scale. Already settled matchdays don't change.
- Predictions pay 150 k€ per correct pick, with no penalty, instead of the curve.
- The player profile breakdown ("Dotations") shows the weighting, e.g. "But ×1,3".

---

## Phase 6: Dashboard (§2). Blocked.

**There is no Dashboard frame** in `UI/Admin/` or in the cached Figma metadata. The Figma MCP quota is used up, so it can't be fetched from here. **Needed:** a PNG export of the Figma "Dashboard" frame, dropped into `UI/Admin/`. Once it is there, the page is rebuilt on it, keeping the existing data queries (KPIs, current matchday, items to process, audit log).

---

## Open questions for the client

1. **"Erreur" status (1.9):** is it "goals entered don't match the score"? Or something else?
2. **Stopwatch column (2.6):** keep it for the Fergie Time bonus, or drop both?
3. **Owned player moved to another club (3.8):** OK if a manager temporarily has 5 players from one club?
4. **Bench players (5.2):** the Figma scale has one value per position (no starter/substitute pair). We plan to apply the same scale to the bench, counting only toward the "Banc de touche" ranking and squad value, never the budget, as today. Correct?
5. **"Titulaire" prime and players who come on as subs (5.2):** does a player who comes on at 70′ get the appearance prime × PB (here ×0.2)? We plan yes.
6. **"Non joué −200 k€" (5.2):** it is not in Figma. Remove it (0 € for a player who doesn't play)? We plan to keep it as an editable line set to 0 by default.
7. **Dashboard (6):** please export the Figma frame.

## Order of work and estimate

| Phase | Content | Risk | Estimate |
|---|---|---|---|
| 1 | Saisie screen | Low (display) | 0.5 day |
| 2 | Match sheet | Medium (writes stats) | 1 day |
| 3 | Season pages, modal, owned-player club, bugs | Medium (one guard migration) | 1.5 days |
| 4 | Manager profile | Low (reuses tested actions) | 0.5 day |
| 5 | Barèmes and scoring model | **High (money)** | 2 days, including tests |
| 6 | Dashboard | Blocked on the frame | 0.5 day once received |

Phases 1–4 can ship before the client answers. Phase 5 starts once questions 4–6 are answered, or with the defaults above if the client agrees.

---

## Status (29 Nov 2026)

Implemented on branch `admin-feedback-nov29`, one commit per phase: 1–3 `6940e2b`, 4 `2a95160`, 5 `bf405a1`. Phase 6 (Dashboard) is still blocked on the Figma frame.

| Check | Baseline | After |
|---|---|---|
| `tsc --noEmit` | OK | OK |
| ESLint `src` + `tests` | 0 errors, 33 warnings | identical (same rules, same files) |
| `test:rules` | 32/32 | 39/39 (new: golden 321 000 €, weighting, bonuses, flat budget / predictions) |
| `test:database` | 13/13 | 13/13 |

**Open questions 4–6 used these defaults:**
- **Bench:** same scale; still counted as Bench primes only.
- **Subs coming on:** they get the appearance prime × PB.
- **"Non joué":** editable line, 0 € by default.

**Found and fixed along the way:**
- The create-season modal was squeezed by a page-header CSS rule.
- The hosted `admin_edit_resource` lacked `marketfoot_value`: saving the roster of an active season failed. Migration 035 restores it.
- Choosing "Ajouter un nouveau joueur" with an empty search did nothing.

**Not clicked through:** the trophy image upload. The headless screenshots cannot attach a file, and the first upload creates the first stored Barèmes version.

**Known limitation:** the player-profile per-match prime list recomputes past matches with the current barème. Settled totals (stored) do not change.

## Client answers (6 Dec 2026) and what changed

| # | Client answer | Status before | Change |
|---|---|---|---|
| 1 | "Erreur" means a data-entry slip, from inattention or something forgotten. | Only flagged when total goals ≠ score. | `src/features/admin/sheet-issues.ts` checks each team: goals vs score (own goals count for the opponent), 11 starters, a starting goalkeeper, assists ≤ goals, penalties ≤ goals, no action with 0 minutes, no starter without minutes, no team left empty. The Saisie button's tooltip and a banner on the sheet list the slips. |
| 2 | New list of 8 bonuses: Football champagne, Caviar en stock, La chatte à Dédé, Here we go, Sorti du frigo, Prime time, Draps propres, Le Cholismo. | 6 old bonuses (Le Turpin, Clean Sheets, Fergie Time…). | Catalogue, rules (`isBonusSuccessful`), settings and settlement inputs updated. Migration 043 widens `bonus_plays` ids; retired ids stay valid for history. Fergie Time is gone, so the stopwatch column left the match sheet (stored values kept). "Prime time" = Sunday kick-off at 19:00 or later, Paris time. "Here we go" = bought in the squad's executed orders of the latest completed Mercato up to that matchday. |
| 3 | A squad pushed above 4 players of a club by real transfers keeps them, can't add another from that club, and must drop to 3 before buying one. | SQL and the transfer screen were right; the direct-transfer server action refused every transfer when any club was above 4. | `validateReplacementClubLimit` now counts only the bought player's club. |
| 4 | Weighting examples (Godts +108 000, Dembélé +321 000, Alexsandro −72 000). | Godts and Dembélé matched; Alexsandro gave −64 000 because goals conceded were PB-weighted. | Goals conceded are no longer weighted. All three examples are tests. |
| 5 | No starter / substitute prime: one playing-time prime with PB. | Already one prime for everybody, labelled "Titulaire". | Renamed "Temps de jeu" (Barèmes, breakdowns); 90′/68′/42′/15′ examples are tests. |
| 6 | "Non joué" stays at −200 k€. | Default 0. | Default −200 000 € (no stored Barèmes row, so it is live). |
