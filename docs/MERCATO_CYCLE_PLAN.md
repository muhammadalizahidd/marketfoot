# Mercato cycle, window freeze and freeze banner: implementation plan

Date: 2026-12-11. Status: implemented in code on 2026-12-11 (M1–M6, M8). Not applied to the hosted DB or deployed yet (M7). Tests: rules 66/66, database + admin 43/43.

Sources: `docs/MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` (front matter `1.3-product`, the latest PRD) §6.2, §7.1, §7.4, §7.5, §8, §9,
and `MarketFoot_Game_Rules_v2.pdf` §6–7 and §11 (wins on conflicts). No newer PRD exists: the Nov 28 and Nov 29 client feedback
only repeats the transfer help text ("4 transferts entre chaque journée, mercato compris").

---

## 1. What the latest PRD expects, and what the code does

| Topic | PRD / Game Rules v2 | Code today |
|---|---|---|
| Cycle order (§7.1, §7.5) | Freeze 2h before each kickoff → matches → **admin settlement** (primes, values, budgets, rankings) → **Mercato 24h** (order book) → close: orders execute, values recalculated → **unfreeze**: free transfers until the next matchday | J_N `open` → `mercado` → `closed` → `settled`. The Mercato runs **before** settlement and on the matchday **just played** |
| Squad used for scoring | Squads as they were at each team's freeze | Snapshot taken at `mercado → closed`, i.e. **after** Mercato orders executed: players bought in the Mercato earn primes for a match played before the purchase |
| Freeze check during the Mercato | Mercato players are not frozen; it is a window between two matchdays | `assert_transfer_allowed` checks J_N kickoffs, which are all past → **every order fails `TEAM_FROZEN`** in a real cycle |
| Line-up, captain, predictions during the Mercato (§7.4) | Allowed | Line-up/captain blocked (same J_N freeze check). During the admin's "Gel total" everything is blocked (site freeze) |
| Quota (§8.1) | 4 between two matchdays, Mercato orders and the free transfers after the unfreeze share it ("3 orders → 1 free transfer left") | Mercato orders counted on J_N, free transfers after the unfreeze on J_N+1: up to **8** between two matchdays |
| Mercato close (§7.1 step 6) | Closing = the **transfer window** is closed, orders execute | `freezeMercato` sets `site_state.frozen = true`: the **whole site** is read-only (line-up, captain, bonus, predictions, onboarding) |
| Figma "Team Page – Transfer MERCATO" | Help message gives the Mercato closing date and time | Generic text, no date |
| 24h window | Orders until the closing time | Orders accepted until the admin clicks "close", `mercato_closes_at` is not enforced |
| Worked examples (§9.5) | €1,060,000 / €1,072,000 / −€1,046,000 (no commission) | Charges €100,000 commission per order (Barèmes `transfers.fixedMercadoCommission`) → €960k / €972k / −€1,146k. **Client decision** |

Correct today and kept as is: same-position swap, 4-per-club limit (pending orders included), free-transfer budget rule with the
negative-budget exception, 10/9/8 and 8/7/6 tax computed in SQL, pre-Mercato values for acceptance, (buys − sales) × 20 000 ÷ 2
at execution, initial-squad sales not counted, value floor, tax on the executed value, negative budget allowed after execution,
cancel frees a slot, transfer history (date, type, players, values, balance).

---

## 2. Target model

**The Mercato belongs to the next matchday's cycle.** A matchday's life becomes:

```
J1:    draft ──► open ──► closed ──► settled
J_N+1: draft ──► mercado ──► open ──► closed ──► settled
                 (window)    (free transfers, progressive freeze)
```

- `open → closed` ("Clôturer la journée"): all matches of J_N are played; the squad snapshot is taken here, before any Mercato.
- `closed → settled`: settlement, unchanged.
- `draft → mercado` for J_N+1: allowed only when J_N is `settled` (PRD: the Mercato opens once primes and values are published).
- `mercado → open`: after the orders are executed ("Rouvrir les transferts libres" = the PRD unfreeze).
- `draft → open` stays for J1 (no Mercato before the first matchday) and when the admin skips a Mercato.

What this fixes, without touching the rules themselves:

- orders and the following free transfers share `matchday_id = J_N+1` → the quota of 4 is shared as the PRD says;
- the freeze check looks at J_N+1 kickoffs (future) → orders work, line-up/captain stay possible during the Mercato;
- the J_N snapshot is taken before the Mercato → no primes for players bought afterwards;
- the Mercato uses post-settlement values and budgets;
- tax band uses J_N+1's number (MD18 band starts with the Mercato before MD18). Note for the client, no code impact.

**Closing the Mercato freezes the transfer window, not the site.** `mercato_stage` keeps `open → frozen → updated`, but:

- `frozen` / `updated` block only: placing an order, cancelling an order, free transfers (already blocked by status `mercado`);
- line-up, captain, bonus, predictions and onboarding stay available (PRD §7.4 / §7.5);
- `site_state` ("Gel total") is no longer touched by the Mercato screen. It stays as a manual maintenance switch in Paramètres.

---

## 3. Work items

### M1. Database lifecycle (migration `202612110044_mercato_next_matchday.sql`)

1. `admin_transition_matchday`: allowed transitions become `draft→open`, `draft→mercado` (previous matchday `settled`), `mercado→open`
   (requires the run executed: reuse the `prevent_closing_unexecuted_mercado` check on `mercado→open`), `open→closed`
   (takes the snapshot, code moved from the `mercado→closed` branch). Drop `open→mercado` and `mercado→closed`.
2. `sync_mercato_stage` trigger: `draft→mercado` sets stage `open` and `mercato_opens_at`; `mercado→open` sets stage `thawed`.
3. `lock_mercado_day`: also refuse an insert when `mercato_closes_at` is set and `now() > mercato_closes_at` (`MERCADO_CLOSED`).
4. `cancel_mercado_order`: require `mercato_stage = 'open'` (today only status `mercado`).
5. `assert_transfer_allowed`: unchanged. It already counts direct + Mercato on the same `matchday_id`, which is now the right cycle.
6. Publishing rule: J_N+1 may leave `draft` only when no earlier matchday is `open` (unchanged) **and**, for `mercado`, J_N is `settled`.
7. Data: existing QA rows are left as they are (J1–J3 settled, J4–J13 closed; old Mercato runs stay on their matchday for history).
   Schedule columns (`mercato_opens_at`, `mercato_closes_at`, `thaw_at`) now describe the window **before** the matchday they sit on.
   One-off `update` shifts the values of not-yet-started windows from J_N to J_N+1 (only rows with `mercato_stage = 'idle'` and
   `status = 'draft'`). Back up `matchdays` first (`backups/`), as in the earlier imports.

### M2. Admin Mercato and Saisie flows

- `src/features/admin/mercato-actions.ts`
  - `openMercato`: pick the first `draft` matchday of the active season whose previous matchday is `settled`; transition to `mercado`.
    Set `mercato_closes_at` to opens + 24h when the Saisie schedule has none.
  - `freezeMercato` → rename `closeMercatoWindow`; sets stage `frozen` only. **Remove `setSite(...)`** here, in `reopenMercato`,
    `thawSite` and `openMercato`.
  - `thawSite` → rename `reopenFreeTransfers`; transition `mercado→open`, set `thaw_at`.
- `src/app/admin/mercato/page.tsx`: labels "Fermer le mercato" (not "…et geler le site"), stepper "Fermeture du mercato" instead of
  "Gel total", "Dégel & transferts libres"; drop the "Site gelé / Site ouvert" chip (it now lives only in Paramètres); "Ouvrir le
  mercato" text says which matchday it prepares ("Mercato avant J{n}").
- `src/features/admin/saisie-actions.ts` / `src/app/admin/saisie/page.tsx`
  - new button "Clôturer la journée" on an `open` matchday whose matches are all past (`open→closed`, snapshot).
    `publishMatchday` keeps its fallback that snapshots a matchday closed outside the flow.
  - "Publier (règlement)" no longer says "Mercato terminé"; it requires `closed`.
  - Déroulé fields read "Mercato avant cette journée : ouverture / fermeture / transferts libres".
  - "Publier" on a `draft` matchday after J1 offers two choices: open the Mercato (default) or open directly without Mercato.
- `src/app/admin/page.tsx` dashboard phase text follows the new statuses.
- `src/app/admin/parametres/page.tsx`: remove "Le gel total est aussi déclenché automatiquement par l’écran Mercato".

### M3. Gamer side: window freeze instead of site freeze

- `src/features/transfers/actions.ts`: keep the `siteFrozenReason()` guard (maintenance), add a Mercato-stage guard: order submit and
  cancel need `mercato_stage = 'open'`; message "Le mercato est fermé : les ordres sont en cours d’exécution."
- `src/features/squad/actions.ts`, `bonus-actions.ts`, `predictions/actions.ts`, `onboarding/actions.ts`: unchanged (only the
  maintenance freeze blocks them, and the Mercato no longer sets it).
- `src/app/(app)/transferts/page.tsx` + `transfer-manager.tsx`:
  - quota counter = completed direct transfers + pending/executed orders of the current `matchday_id` in **both** phases;
  - Mercato help text with the closing time (Figma screen 15): "Le mercato ferme le {date} à {heure}. Ajoute tes ordres avant.";
  - stage `frozen` / `updated`: panel shows "Mercato fermé, exécution des ordres en cours", no add/cancel buttons, order list read-only;
  - stage `thawed`: back to free transfers.
- `src/features/transfers/actions.ts` `loadTransferContext`: the current matchday is the first `mercado` or `open` one (unchanged query,
  now correct).

### M4. Freeze banner layout (screenshot 11 Dec: the banner pushes the pitch and panels sideways)

Cause: `src/app/(app)/layout.tsx:92` renders `.site-freeze-banner` as a child of `AppShell`, so it becomes a flex item of `.ms-body`
(sidebar | banner | page) and takes a column next to "Mon équipe".

Fix:
- `AppShell` gets a `notice?: ReactNode` prop, rendered **above** `.ms-body` in its own full-width row (same 1440px max width and
  16px side padding), not inside the flex row.
- `layout.tsx` passes the banner through `notice` instead of `children`.
- `shell.css`: `.ms-notice { max-width: 1440px; margin: 16px auto 0; padding: 0 16px; box-sizing: border-box }`; the banner keeps
  its colours; `mobile.css` keeps the 12px top margin.
- After M3 the banner only appears for a maintenance freeze. Mercato state is shown inside the Transfer panel (M3), never as a
  page-level strip.
- Check at 1440, 1280 and 390 px on `/mon-equipe`, `/transferts`, `/pronostics` with the site frozen and with the Mercato closed.

### M5. Consumers that assume "Mercato matchday = played matchday"

Re-read each and adjust the matchday they group by (the Mercato of J_N+1 is "the last Mercato" after J_N):

- `src/data/repositories/performance-repository.ts`: transfer history and "Mercato earnings" group by `matchday_id`; Mercato orders now
  show under the matchday they prepare (same as free transfers). Label the history row "Avant J{n}".
- `src/data/repositories/players-repository.ts`, `player-profile-repository.ts`, `squad-counts-repository.ts`, `mon-equipe/page.tsx`
  ("depuis le dernier mercato", "last mercato" counts): use the latest `mercado_runs.executed_at`, not a matchday number.
- `supabase/migrations/202612010040_hall_of_fame_sql.sql` (Mercato record "par journée"): keep grouping by run matchday, label it as
  the Mercato before that matchday.
- `src/app/admin/managers/[id]/page.tsx`: order list label.

### M6. Tests

- `tests/admin/mercato-transfers.test.ts`: rewrite the lifecycle steps (`draft→mercado→open`, `open→closed`); add
  - an order on J_N+1 while J_N's matches are all past → accepted (no `TEAM_FROZEN`);
  - 3 orders executed then 1 free transfer accepted, 2nd free transfer → `TRANSFER_QUOTA`;
  - J_N snapshot has no player bought in the following Mercato;
  - order after `mercato_closes_at` → `MERCADO_CLOSED`; cancel during stage `frozen` → refused;
  - closing the window leaves `site_state.frozen = false`; `update_squad_lineup` works during stage `frozen`;
  - `open→mercado` and `mercado→closed` → `INVALID_LIFECYCLE_TRANSITION`.
- `tests/database/integrity.test.ts`, `a3-squad-activation.test.ts`: snapshot moves to `open→closed`.
- Rule tests: worked examples of §9.5 with commission 0 (Barèmes override) give 1 060 000 / 1 072 000 / −1 046 000.
- `npx tsc --noEmit`, `npm run lint`, the rules/database test suites.
- Update `docs/FULL_PLATFORM_TEST_SCRIPT.md` parts I and J (settlement before Mercato; window close no longer freezes the site) and
  rebuild `docs/MarketFoot_Test_Script_A-Z.pdf`.

### M7. Rollout

1. Back up `matchdays`, `mercado_orders`, `mercado_runs`, `site_state`.
2. Set `site_state.frozen = false` (the hosted site is frozen today by the old Mercato flow).
3. Apply migration 044 through the pooler (see `db-access-pooler` memory), then deploy the app.
4. Dry run on a throwaway matchday of the QA season (never J1–J13): close J14 → settle → open Mercato before J15 → 2 gamers
   place orders → close window → execute → reopen free transfers → 1 free transfer → J15 kickoff freeze.

---

### M8. Automatic and manual Mercato (client, 11 Dec)

Client brief: the window opens automatically at a preset, editable time (Monday 20:00) **or** manually; closes automatically
(Tuesday 20:00) **or** manually; closing disables Mercato orders; then direct transfers open; the next matchday freezes team by team
(kickoff − 2 h, e.g. Auxerre–Toulouse 20:45 → 18:45), every other player stays transferable.

What exists today (verified 11 Dec):

| Piece | State |
|---|---|
| Manual controls | **Exist** in `/admin/mercato`: Ouvrir, Prolonger, Fermer, Réouvrir, Mettre à jour les valeurs, Annuler le mercato, Dégeler |
| Default times | **Exist**: Paramètres "Calendrier par défaut du Mercato" (`rules_settings.schedule`: Mon 20:00 / Tue 20:00 / thaw Tue 20:30) |
| Per-matchday times | **Exist**: Saisie "Déroulé" (`matchdays.mercato_opens_at`, `mercato_closes_at`, `thaw_at`), prefilled from the defaults after the last kickoff |
| Something that acts on those times | **Missing**: no cron, no API route, no scheduled function. The times are only displayed |
| Closing time enforced on orders | **Missing** (M1.3 adds it) |
| Progressive freeze, all teams frozen after the last match | **Exists** (`assert_transfer_allowed`, kickoff − 2 h) |

Design:

1. **Mode switch.** Barèmes/Paramètres key `schedule.mode`: `auto` (default) or `manual`, plus a per-matchday override
   `matchdays.mercato_mode` (`auto` / `manual` / null = season default), editable in Saisie "Déroulé" and on `/admin/mercato`.
   In `manual`, nothing moves by itself. In `auto`, the scheduler runs the steps below. Manual buttons work in both modes; the
   scheduler always continues from whatever state it finds, so a manual open or close is never undone.
2. **Scheduler.** systemd timer on the VPS (`deploy/vps/marketfoot-mercato.timer`, every 5 minutes; it was a Netlify function until 26 Dec 2026) calls
   `POST /api/cron/mercato-tick` with a secret header (`CRON_SECRET`). The route runs `runMercatoTick()`
   (`src/services/transfers/mercato-scheduler.ts`), which takes an advisory lock and does at most these steps, each idempotent and
   written to `admin_audit_log` with actor "system":
   - **open**: `now ≥ mercato_opens_at`, next matchday `draft`, previous matchday `settled` → `draft→mercado`.
     If the previous matchday is not settled yet, do not open; show "Mercato en attente du règlement de J{n}" on the admin
     dashboard and open at the next tick after settlement (client to confirm, §4.3).
   - **close**: `now ≥ mercato_closes_at`, stage `open` → stage `frozen` (window only, never `site_state`).
   - **execute**: stage `frozen` → `executeMercado()` → stage `updated`.
   - **direct transfers**: `now ≥ thaw_at` (default = close time + 30 min), stage `updated` → `mercado→open`.
   A 5-minute tick can be up to 5 minutes late; the database refuses orders after `mercato_closes_at` (M1.3), so the closing time is
   exact for gamers even when the tick is late.
3. **Admin screen.** `/admin/mercato` shows the mode, the next automatic step and its time ("Fermeture automatique mardi 20:00"),
   and the last tick time (warn if older than 15 minutes, i.e. the scheduler is not running). Prolonger moves `mercato_closes_at`, which
   the scheduler then follows.
4. **Gamer screens.** The Transfer panel shows the opening time before the window ("Mercato lundi 20:00") and the closing time during
   it (Figma screen 15). The header countdown ("Team frozen in …") stays as is.
5. **Tests.** Scheduler unit tests with a fixed clock: each step fires once, a manual action between ticks is respected, `manual`
   mode does nothing, no open before settlement, late tick still cannot accept a late order.

Size: M. Depends on M1 (lifecycle) because the steps use the new transitions.

## 4. Decisions to confirm with the client

1. **Commission**: keep €100,000 per order, or 0 so the §9.5 worked examples hold? (Barèmes value, no code change.)
2. **Squad creation during the Mercato**: allowed (default in this plan) or blocked until the free-transfer phase?
3. **Mercato before the first matchday after a skipped round** (postponed matchday): open directly (`draft→open`) by default.
4. ~~Automatic open/close~~: confirmed by the client on 11 Dec, see M8 (replaces B5 in `PRD_COMPLETION_PLAN.md`).
   Open question: if the match sheets are not settled by Monday 20:00, should the Mercato wait for settlement (plan default) or open
   anyway on pre-settlement values?
5. After the automatic close, should orders execute and direct transfers open automatically (plan default: execute at close, direct
   transfers at the "thaw" time, 30 min later), or does the admin want to check the execution preview first in that case?

## 5. Order and size

M4 (banner, S) and the `setSite` removal from M2/M3 (S) can ship first and alone: they fix the screenshot and the site-wide freeze
without touching the lifecycle. Then M1 + M2 + M3 + M5 + M6 together (M–L), because the lifecycle change has to land in one
migration and one deploy. M8 (automation) last, on top of the new lifecycle.
