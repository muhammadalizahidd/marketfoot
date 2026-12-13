# Per-player freeze: transfers, line-up, captain, bonus, predictions — implementation plan

Date: 2026-12-13. Status: F1–F4 implemented on 13 Dec (migration 202612130045_freeze_per_player.sql, applied to the hosted DB on 13 Dec); F5 waits for B0. Tests: rules 68/68, database 46/46.

## 1. The rule (client, 13 Dec)

> Captain, transfer and composition have the same logic. Deactivate only for the players who are playing in 2 hours; the rest
> are still available for switch, transfer or captain. The only thing which is deactivated when the day begins is the bonus.
> Predictions can be changed until the beginning of each match.

Worked example: PSG–PFC at 19:00, my captain is Dembélé (PSG). Until 17:00 I can swap him for any player whose match is later.
From 17:00 he stays captain. I can never make a player whose match has started or finished my captain.

| Action | Locks for a player | Rest of the squad |
|---|---|---|
| Free transfer / Mercato order | when **his club's** kickoff − 2 h is reached (sold **or** bought player) | still transferable |
| Line-up (starter ↔ bench) | same, for every player whose starter/bench status would change | still movable |
| Captain | same, for the current captain **and** the new one | still selectable |
| Predictions | each match at **its own kickoff** | other matches still open |
| Bonus | the whole matchday, once, "when the day begins" (see §2) | — |

A player whose match has already been played in the current matchday stays locked (kickoff − 2 h is in the past), which is
also what Game Rules v2 p. 7 says: "no transactions on players due to take part in the match concerned, or who took part in an
earlier match of the same matchday".

## 2. Bonus: what the documents say

| Source | Text |
|---|---|
| PRD v1.3 §6.4 | "A bonus can be chosen up to **2 hours before the first match of the matchday**." |
| PRD v1.3 §26 (constants) | "Bonus … locks 2h before the first match of the matchday" |
| Game Rules v2 §09 (client PDF, wins on conflicts) | No lock time given. Timeline p. 6: "1. Teams frozen (2 h before their match) → 2. Start of a matchday's matches" |
| PRD_GAP_ANALYSIS | "one bonus per matchday locked 2 h before first match" (records what was built) |

No document says the bonus locks at the first kickoff itself. The written rule is **first kickoff − 2 h**, which is also the
moment the first teams freeze, i.e. the first step of the matchday in the Game Rules timeline. The code already does exactly that
(`play_bonus` / `unplay_bonus`, migration 025; bonus panel in `mon-equipe/page.tsx`).

**Decision needed (B0):** keep "first kickoff − 2 h" (documents, no change) or move it to "first kickoff" (client's wording
"when the day begins" read literally). If it moves, item F5 below applies; otherwise F5 is dropped.

## 3. What the code does today (checked 13 Dec)

| Area | Where | Today | Matches the rule? |
|---|---|---|---|
| Transfers (server) | `assert_transfer_allowed` (migration 011) | `TEAM_FROZEN` when the sold or bought player's club has a match in the matchday with `kickoff − 2 h ≤ now()` | Yes, except postponed matches (G2) |
| Line-up + captain (server) | `update_squad_lineup` (migration 038) | `TEAM_FROZEN` only if a frozen player's `is_starter` or `is_captain` would change | Yes, except postponed matches (G2) |
| Predictions (server) | `save_prediction` (migration 010) | refused at the match's own kickoff, postponed matches refused | Yes |
| Bonus (server) | `play_bonus` / `unplay_bonus` (migration 025) | locked at first non-postponed kickoff − 2 h | Yes per PRD (B0) |
| My Team page | `mon-equipe/page.tsx:48`, `lineup-manager.tsx` | own frozen players greyed, swap blocked with a message | Yes |
| Captain panel | `captain-panel.tsx` | frozen candidates disabled. **But** when the *current* captain is frozen, the other starters stay clickable and "Valider" fails on the server | **No (G3)** |
| Transfer page, own players | `transferts/page.tsx:56`, `transfer-manager.tsx:219` | frozen players can't be picked for sale, hover hint | Yes |
| Transfer page, players to buy | `transfer-manager.tsx:195` catalogue | players of frozen clubs are listed and selectable; the server refuses at submit | **No (G1)** |
| Postponed match | all of the above | a postponed match keeps its old `kickoff_at`, so its two clubs are frozen for the rest of the matchday although they don't play | **No (G2)** |
| Page left open | all gamer pages | frozen state is computed once at render; a player who freezes while the page is open still looks available until refresh (server still refuses) | Partly (G4) |
| Maintenance "Gel total" | `siteFrozenReason()` | blocks everything; manual switch in Paramètres only (Mercato no longer sets it) | Yes, keep |

## 4. Work items

### F1. Postponed matches don't freeze (SQL, migration `2026121300xx_freeze_per_player.sql`)
- `assert_transfer_allowed`: add `and not m.is_postponed` to the `TEAM_FROZEN` check.
- `update_squad_lineup`: same in its `TEAM_FROZEN` join.
- One shared helper so the two can't drift:
  `public.club_frozen(p_matchday uuid, p_club uuid) returns boolean` = exists a non-postponed match of that matchday involving the club
  with `kickoff_at − rule interval ≤ now()`; both functions call it. Freeze offset read from Barèmes (`freeze.offsetHours`, default 2)
  only if that key already exists; otherwise keep the literal 2 h (no new setting unless asked).
- TS mirror: `src/rules/freeze.ts` gets `frozenClubs(fixtures, now)` that skips `is_postponed`; `mon-equipe` and `transferts` pages
  select `is_postponed` and use it.

### F2. Buy list shows frozen clubs as unavailable (G1)
- `transferts/page.tsx`: pass the frozen club set to `TransferManager`; `CataloguePlayer` gets `frozen?: boolean`.
- `transfer-manager.tsx`: frozen catalogue rows are disabled (same look as own frozen players) with the hint
  "Match dans moins de 2 h : ce joueur ne peut pas être acheté pour l'instant." Add a "Masquer les joueurs figés" toggle only if the
  list gets noisy (default: show them disabled, sorted last).
- During the Mercato the set comes from the matchday being prepared (J_N+1), which is what `assert_transfer_allowed` checks.

### F3. Captain locked once the current captain is frozen (G3)
- `lineup-manager.tsx`: `captainLocked = members.find(m => m.isCaptain)?.frozen`.
- `captain-panel.tsx`: when `captainLocked`, every row and "Valider" are disabled and the panel says
  "Ton capitaine joue dans moins de 2 h ou a déjà joué : il ne peut plus être changé pour cette journée."
- Same for the line-up tab: a frozen captain can't be benched (already blocked by `member.frozen`, just check the message).
- Server already refuses (`TEAM_FROZEN`); map it in `squad/actions.ts` to the captain wording when the captain changed.

### F4. Freeze state refreshes itself (G4)
- Pages compute `nextFreezeAt` = the earliest `kickoff − 2 h` still in the future for the matchday (non-postponed).
- A small client hook (`useRefreshAt(nextFreezeAt)`) calls `router.refresh()` at that instant (+ a few seconds), so players grey out
  on time without a manual reload. Same hook for predictions (refresh at the next kickoff) and the bonus lock.
- No polling; one timer per page.

### F5. Bonus lock moved to first kickoff — only if B0 says so
- `play_bonus` / `unplay_bonus`: `now() >= v_first` instead of `v_first − interval '2 hours'`.
- `mon-equipe/page.tsx`: `locked = now >= firstKickoff`.
- Texts: `bonus-panel.tsx` "Verrouillé au coup d'envoi du premier match", `bonus-actions.ts` `BONUS_LOCKED` message.
- Docs: PRD §6.4 / §26 note "changed by client 13 Dec".

### F6. Tests
- `tests/database`: with a fixed fixture (PSG–PFC 19:00, OM–OL 21:00):
  - 17:30: transfer selling a PSG player → `TEAM_FROZEN`; selling an OM player → ok; buying a PSG player → `TEAM_FROZEN`;
  - 17:30: captain Dembélé → OM player → `TEAM_FROZEN`; captain OM player A → OM player B → ok;
  - 17:30: swap an OM starter with an OM bench player → ok; bench a PSG starter → `TEAM_FROZEN`;
  - 22:00 (PSG match finished, OM–OL still 21:00 → frozen): everything involving PSG, OM, OL refused; other clubs ok;
  - postponed match with past kickoff → its clubs not frozen;
  - prediction on OM–OL at 20:59 ok, 21:00 refused; PSG–PFC at 19:00 refused;
  - bonus at first-kickoff − 2 h (or first kickoff after F5) refused, one minute before ok.
- `tests/rules/freeze.test.ts`: `frozenClubs` with postponed matches.
- `npx tsc --noEmit`, `npm run lint`, rules + database suites.
- Manual check at 1440 and 390 px on `/mon-equipe` (Composition, Capitaine, Bonus) and `/transferts`.

### F7. Rollout
1. Back up nothing (functions only, no data change).
2. Apply the migration through the pooler (`node .figma-cache/apply.mjs …`), then deploy.
3. Update `docs/FULL_PLATFORM_TEST_SCRIPT.md` (freeze section) and the PRD constants line if F5 ships.

## 5. Out of scope / unchanged
- Squad creation during a freeze keeps the activation rule (squad plays from the next matchday, PRD §6.2); players of frozen clubs
  can still be picked for a new squad. Say if the client wants them blocked too.
- Mercato window close (`mercato_stage`) and the maintenance "Gel total" are separate switches and stay as they are.
- The 2 h offset stays fixed unless the client asks for a Barèmes setting.

## 6. Order and size
F1 + F3 + F2 (S–M, one migration, one deploy) → F6 → F4 (S) → F5 only after B0.
