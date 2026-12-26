# Rules in examples: check and implementation plan (24 Dec 2026)

Source: the client's `MarketFoot - Rules in examples.docx` (16 Dec 2026) and the client's message about the 50 % share.
Checked against the code and, read-only, against the live database on 24 Dec.

## 1. The rule the client asked about

During the Mercato the player's **value** takes the full change. The **price** of the managers who buy or sell him takes half of it.

```
change       = (purchases - sales) x 20 k€        (sales from an initial squad count for 0)
new value    = previous value + change            (100 %)
Mercato price = previous value + change x 50 %    (paid by buyers, received by sellers)
```

50 purchases: the value rises by €1,000,000, and each buyer gains €500,000 because he paid half of the rise.

**Before this work the site did not do that.** It moved the value itself by only 50 % and used that same figure as the price, so the
player rose by €500,000 and the buyer gained nothing.

## 2. Check, section by section

| # | Document | Before | Action |
| --- | --- | --- | --- |
| 1 | Matchday earnings, captain ×2, bonus 10 % rounded to €1k, bench pays nothing into the budget | OK | Test with the document's figures |
| 2 | All 19 players' primes move their value; ranking = 19 players + budget | OK in the code since 22 Dec | Test with the document's figures |
| 3 | A matchday can take the budget below zero | OK | Test |
| 4 | Captain at most 6 times, 4 transfers, 4 per club, same position | OK | None |
| 5 | Mercato: value 100 %, price 50 % | **Wrong**: 50 % and 50 % | **G1** |
| 6 | Sales from an initial squad count for €0 | **Never worked**: every squad member is stored as "not initial" (76 of 76 live) | **G2** |
| 7 | An order can be paid for by the other orders in the book | **Wrong**: the app checks each order alone (the database is right) | **G3** |
| 8 | Club limit counts the other orders in the book | **Partly**: the app ignores pending orders | **G3** |
| 9 | Negative budget: a Mercato book is accepted if it makes the budget go up | **Wrong**: always refused below €0 | **G4** |
| 10 | An order that pays for another one, or keeps the club limit, cannot be deleted | **Missing** | **G5** |
| 11 | Mercato cost = tax only (8 %), no commission | Live setting is 0, but the default is still €100k and a "Commission" line is shown | **G6** |
| 12 | Orders still execute when the final budget is negative | OK | Test |
| 13 | Direct transfer: full displayed value, 10 % tax, negative budget must go up | OK | Test |
| 14 | Top Achats / Top Ventes show the full change | Follows the value, so wrong only because of G1 | Fixed by G1 |

## 3. Work

- **G1** (`src/rules/transfers.ts`, execution service, migration 047 `commit_mercado_run`): full change on the value; price = previous
  value + `mercadoSharePct` of the change actually applied (so the €500k floor is respected), rounded to the euro. The database
  recounts purchases and sales itself and refuses figures that differ, so an old version of the site cannot execute with the old rule.
  Price, value and tax are stored on each execution. Screens: order-book help text, admin Mercato table (new "Prix mercato"
  column), executed orders show the real prices, Barèmes label, "Marché" view for a player bought in the Mercato.
- **G2** (migration 047): `create_initial_squad` marks the 19 players as initial; the old trigger, which could never fire, is removed.
  Existing squads: every member the manager never bought is marked as initial.
- **G3** (transfer action, order service, transfer panel): budget and club checks count the whole order book.
- **G4** (rules + `submit_mercado_order`): accepted if the final budget is ≥ 0, or if it was negative and goes up.
- **G5** (`cancel_mercado_order`): a deletion is refused, with the reason, if the remaining orders would break the budget or club rule.
  Deleting an order that costs money is always allowed. An admin can still cancel any order.
- **G6**: default commission 0; the line is hidden when it is 0. The setting stays available in Barèmes.

Tests: `tests/rules/rules-in-examples.test.ts` and `tests/database/rules-in-examples.test.ts` use the document's own figures,
scenarios 1 to 10, part 5 and part 6.

## 4. Going live

1. Back up, then apply `supabase/migrations/202612240047_mercato_full_value_half_price.sql`.
2. Deploy the site straight after. **Do both between two Mercatos**: until the site is updated, the old one cannot execute a Mercato
   (it is refused, nothing is lost).
3. No Barèmes change is needed: the live commission is 0 and "Part appliquée au mercato" is 50 %.

## 5. Live data that was calculated with the old rules

The code only changes what happens next. J1 and the J2 Mercato (23 Dec) already ran with the old rules:

- **J1 primes were never added to the players' values.** `scripts/correct-first-settlement.ts` was not run before the J2 Mercato, and it
  now refuses to run because squads and budgets have moved.
- **J2 Mercato, 5 orders:** the values moved by half, and the sales from initial squads wrongly lowered the value and the price.
- **J1 direct sales, 3 transfers:** the initial-squad sales wrongly lowered the value by €20k each.
- **Blocked accounts:** J1 paid 30 % into them. The total is right, but that money cannot be spent.

Correcting this changes real managers' budgets and ranks, so it needs the client's decision. Question for the client: replay the
J2 Mercato at the prices the new rules would have given, or keep the prices paid and correct only the players' values?

## 6. Not covered by the document

Kept as they are: minimum value €500k, "Non joué" −€200k, tax bands after J17 and J26 (7 % / 6 % and 9 % / 8 %).

## 7. Status (24 Dec 2026)

**Live since 24 Dec 2026, 13:50 UTC.** Migration 047 is applied (68 of 76 squad members marked initial; no budget or value moved) and the
site is updated on the VPS and on Netlify. The signed-in pages were not opened after the deploy.
Section 5 (J1 and J2 data) still waits for the client.

**Values with cents (25 Dec 2026).** 32 active players have a value with cents. 27 could not be bought in a direct transfer and 31 could
not be bought in the Mercato, because their tax was not an exact number of cents. The tax is now rounded to the nearest cent on the
site and in the database (migration 202612250048), and one such order can no longer stop a whole Mercato.
Live since 25 Dec 2026 (VPS, Netlify and migration 048).
