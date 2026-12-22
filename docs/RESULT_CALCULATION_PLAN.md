# Result calculation: implementation plan (22 Dec 2026)

Sources: the client's `MarketFoot - Result calculation rules_1.docx` and WhatsApp messages of 16 Dec 2026. Checked against the code and the live data on 22 Dec. Nothing here is built yet.

This answers the open question in `CLIENT_FEEDBACK_DEC15_PLAN.md` §3.3: **yes, primes move the MarketFoot value.**

## 1. What the client wants

```
Matchday earnings = primes of the 11 starters (captain ×2) + successful bonus + predictions
New budget        = previous budget + matchday earnings          (100 %, no blocked account)
Player value      = previous value + his base primes             (all 19, no ×2, no bonus)
Overall total     = value of the 19 players + budget             (this is the general ranking)
```

| Item | Budget | Player value |
| --- | --- | --- |
| Starter's base primes | yes | yes |
| Captain's extra share (×2) | yes | no |
| Bonus, predictions | yes | no |
| Substitute's primes | no | yes |
| Managers buying and selling | no | yes |

## 2. Today against the rules

| Rule | Today | Status |
| --- | --- | --- |
| Base primes by position | `explainPlayerMatchEffect` | OK |
| Captain ×2, also when negative | `applyCaptainMultiplier` | OK |
| Substitutes pay nothing into the budget | migration 036 | OK |
| Bonus = 10 % of the starters' total, 0 if failed or negative | `calculateBonusAmount` | OK, but **not rounded to €1k** |
| All earnings go to the budget | 70 % budget, 30 % blocked account | **Setting to change** |
| Base primes added to the player's value | Added to `players.real_value` only, never to `marketfoot_value` | **Missing: main defect** |
| Total = 19 players + budget | Uses `marketfoot_value`, so primes are absent | **Wrong as a result** |
| Total changes with every transfer and Mercato | Ranking is a snapshot from the last settlement | **Missing** |
| Card shows the same figure as the ranking | Card shows the players only | **Missing** |
| Budget may go negative; then only a transfer with a positive balance | `complete_direct_transfer` | OK |

### Proof: Loiduplus, J1 (live data)

| | Live now | Client's document | After this plan |
| --- | --- | --- | --- |
| Starters, captain included | 2,004,000 | 2,004k | 2,004,000 |
| Bonus | 200,400 | 200k | 200,400 (J1 is not recalculated) |
| Predictions | 300,000 | 300k | 300,000 |
| Value increase of the 19 | **0** | 2,602k | 2,602,000 |
| Overall total | **102,504,400** | 105,106k | **105,106,400**, shown as 105.106 M€ |

The primes are already calculated and stored correctly (all settled values match the primes). They are just written to the wrong value column.

## 3. Work

### Step 1. Blocked account at 0 %

- **Works today without code:** Admin › Barèmes › Général, set **Part des primes au budget** and **Part des pronostics au budget** to **100**. The client only saw "Part du compte bloqué", which is greyed out. Checked in the rules code: 100 % leaves nothing blocked.
- Make "Part du compte bloqué" editable for primes and predictions. Each pair is linked: typing 0 % sets the other to 100 % (`baremes/page.tsx`, small client component, same stored key).
- Change the code defaults from 70 to 100 (`settings.ts`). The active version 7 stores 70, so the live setting must also be saved once.
- It applies to future settlements. Money already blocked is handled in step 5.

### Step 2. Primes move the player's value (migration 046)

- `commit_matchday_settlement`: in the `playerValues` loop, also update `marketfoot_value` and add a `player_value_history` row (`marketfoot_value`, reason `matchday_settlement`). The ranking snapshot is taken later in the same function, so its total becomes right without further change.
- Floor: `greatest(least(floor, before), before + prime)`. Without it, the `players_value_floor` trigger would reject the whole settlement.
- Keep writing `real_value`: the catalogue, player profile and Hall of Fame read primes from it.
- `rollback_matchday_settlement`: subtract the recorded change from `marketfoot_value`, with a reversal row.
- Start from the live function definitions, not the files: they have drifted before.

### Step 3. Bonus rounding

`calculateBonusAmount`: round to the nearest €1,000 (200,400 → 200,000).

### Step 4. One total everywhere, always current

- New SQL function `current_standings(season)`: for each manager, current value of the 19 + budget + any blocked money, and the rank.
- `ranking_core`: use it for the general ranking when the latest matchday is shown. Earlier matchdays keep their snapshots, as do rank arrows and honours.
- Read the same function in the sidebar card, sidebar ranking (`getLatestRankings`), profile header, friends table and landing page.
- Card: the large figure becomes the overall total, with **Joueurs** and **Budget** below it, so the sum is visible. Use the same label on the card, the profile and Classements, and add this total as a column in the general ranking (it is not shown there today).

### Step 5. Correct J1 (one-off script, dry run by default)

J1 is the only settled matchday. A rollback is refused by `guard_settlement_rollback` because an account was created afterwards, so correct it in one transaction, after a backup:

1. Add each player's J1 primes to `marketfoot_value`, with history rows. Stop if they already exist.
2. Move blocked money to the budget, with a ledger line per manager.
3. Recalculate the J1 ranking snapshots.

Expected result:

| Manager | Total now | Total after | Rank |
| --- | --- | --- | --- |
| Loiduplus | 102,504,400 | 105,106,400 | 1 → 1 |
| Guizmo12 | 101,025,402 | 103,011,402 | 3 → 2 |
| APEjikoo | 101,808,000 | 101,615,000 | 2 → 3 |
| 4 accounts without a team | 100,000,000 | 100,000,000 | 5–8 → 4–7 |
| Monkey9311 | 100,114,713 | 99,556,713 | 4 → 8 |

**Timing.** The J2 Mercato has 5 pending orders. It stops taking orders on **22 Dec at 20:00 Paris**, but the schedule is in **manual** mode, so the orders run only when an admin executes them. They execute at current player values, so **don't execute them until this correction is done**. Otherwise J2 trades use values without the J1 primes, and the figures above no longer hold.

### Step 6. Screens that read value changes

- **"Marché" view** (`market-history-repository.ts`, `market-period.tsx`): it compares values between two dates, so it would start to include primes. Sum only the market reasons (`direct_*`, `mercado_*`).
- **Percentage on the player card:** no change needed. It will now move after each matchday, as the client asked.
- **Player activity list** (`getPlayerActivity`): primes lines show `real_value`; switch them to `marketfoot_value`.
- **Matchday detail:** the bonus is stored inside one starter's line, so Gouiri reads €1,060k instead of €860k. Show it on its own line.
- **Settlement review (admin):** per manager, show starters, bonus, predictions, budget before and after, value change and total before and after.

## 4. Tests

- **Golden test, Loiduplus J1:** earnings 2,504k, value increase 2,602k, total 105,106k (with the new rounding).
- The client's own checks: budget change = earnings; total = 19 players + budget.
- Captain ×2 and bonus don't change a player's value; substitutes change value but not budget; an unowned player also moves.
- Negative matchday, negative captain, bonus on a negative total, budget below zero.
- Value at the floor; settle, then roll back, returns every value and budget exactly.
- A transfer lowers the total by the tax, plus or minus its effect on player values; card total = ranking total after a transfer and after a Mercato.
- Update the tests that expect 70/30. Run typecheck, lint, rules and database suites.

## 5. Order

1. Step 1 setting (no code), as soon as the client agrees.
2. Steps 2 and 3 with tests, then step 5 as a dry run.
3. Backup, migration 046, deploy, then step 5 for real, before the J2 orders execute.
4. Steps 4 and 6, then the editable field from step 1.

The site runs on the VPS against the live database, so the migration and the J1 correction need explicit approval.

## 6. Questions for the client

1. **Transfers.** The document says the transfer balance does not change the budget, then that transfers do impact it. We will keep: budget = budget + sale − purchase − tax. The overall total is the same either way; counting the balance a second time would be wrong. OK?
2. **"Non joué" (−€200k).** It would now also lower the player's value. In J1 it hit 233 of 514 players. A €2M player who never plays falls to the €500k minimum in 8 matchdays. Is that wanted, or should it affect only the budget?
3. **Minimum value.** Keep €500k, even after bad matchdays?
4. **Managers without a team** hold €100M and would rank above a manager who had a bad matchday (Monkey9311 in J1). Hide them from the ranking until they have a team?
5. **J1.** Correct it with the new rules, and move the money already blocked into the budget?

Defaults if there is no answer: 1 as described, 2 applies to the value (the document says negative primes lower it), 3 yes, 4 no change. 5 needs a clear yes.

## 7. Status and go-live order (22 Dec 2026)

Built and tested locally. Step 1 was done on 22 Dec 2026; steps 2 to 4 remain. Order matters:

1. Apply `supabase/migrations/202612220046_values_follow_primes.sql`. The new site code fails without it (landing page and signed-in pages call `current_standings`); the old code keeps working with it.
2. Deploy the site.
3. Admin, Barèmes: set both blocked shares to 0 %. The live settings are saved in the database, so the new 100 % defaults don't change them.
4. `npx tsx scripts/correct-first-settlement.ts` to preview the J1 correction, then `--apply` once the client agrees. Run it before the J2 Mercato, a free transfer or the next settlement: it refuses to run once a squad or budget has moved.
