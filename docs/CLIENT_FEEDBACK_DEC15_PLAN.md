# Client feedback, 15 Dec 2026: implementation plan

Four requests. Each section says what the client asked for, what the code does today (checked on the live data), and what to build.

## 0. First: which site is the client using?

The screenshot shows the old "Ordres Mercato en attente (3)" card with "Annuler" buttons. That card was removed by the order book (commit `e4f29e7`, 13 Dec). `marketfootapp-fo5e.netlify.app` serves `6c7c46d` (published 14 Dec, 13:33 Paris), which has the order book and the full player list. The three orders in the screenshot are `user_player`'s J15 orders, placed after 14 Dec 15:20, so at that time the client was on **another address that still runs a build from before 13 Dec**.

Action: ask which URL the client uses, then either point them to `marketfootapp-fo5e.netlify.app` or redeploy that site from `thisisusername-dot/marketfootapp`. Points 1 and 2 may already be fixed once they are on the current build. The work below covers what is still missing even on the current build.

## 1. A cancelled Mercato order must disappear from the history

**Today.** Cancelling sets `mercado_orders.status = 'cancelled'`. The order frees a quota slot and moves no money or value. The gamer side already hides it: the order book, the quota count, the player profiles, the Hall of Fame, the performance history and the Top achats/ventes ignore cancelled orders. Two admin screens still show it:

- **Admin › Managers › (manager) › transfer history** (`src/app/admin/managers/[id]/page.tsx`, lines 68 and 78): cancelled orders are listed as "Mercato" with an amount, as if they had happened. `user_player`'s 3 cancelled J15 orders appear there now.
- **Admin › Mercato › order table** (`src/app/admin/mercato/page.tsx`, line 50): cancelled orders stay in the list with an "Annulé" chip.

**Build.**
1. Manager history: select only `pending`, `executed` and `rejected` orders (`.neq("status", "cancelled")`), and show a status chip (En attente / Exécuté / Rejeté) so a pending order isn't mistaken for a done one.
2. Mercato order table: hide cancelled orders by default. Add a small "Afficher les ordres annulés" toggle (`?annules=1`) so the admin can still check them. The count in the title counts only the orders shown.
3. Keep the row in the database and the `transfer.cancel` / `mercado.cancel` audit entries: the audit log stays the record of what happened.
4. Test: a database test where an order is cancelled and then doesn't appear in the queries the two pages use.

## 2. The whole player list when choosing a player to buy

**Today.** Fixed on 14 Dec (`c1d5390`, live on fo5e): the panel lists every active player (it used to stop at the 40 most expensive), scrollable, and "Dans mon budget" keeps only players who can really be bought. The client's complaint matches the old build (see §0).

**Build (small).**
1. The list area is only about 185 px high (`.transfer-catalogue-list`, `max-height: clamp(140px, 18vh, 185px)`), about 5 rows. Raise it to about 320 px on desktop so scrolling through about 500 players is comfortable. Keep the phone layout as it is.
2. Show the count above the list ("487 joueurs") so it's obvious that the list is complete.
3. Check on the deployed site, signed in as `user_player`, that the count equals the number of active players not already owned.

## 3. The percentage on the player card = change in value since the purchase

**Today.** That is already the formula: `(current MarketFoot value − purchase price) ÷ purchase price` (`lineup-manager.tsx` line 114; the same on Transfert and Pronostics). Two reasons it often reads 0%:

1. **Rounding.** The pill rounds to a whole percent (`pitch.tsx` line 69). A purchase or sale by another manager moves a value by ±€20k, about 0.2–0.5% of a typical player, which rounds to 0%. Example on `user_player`: Amoura +0.3% and Nibombe −0.2% both show "0%".
2. **What moves the value.** The MarketFoot value changes only when the player is bought or sold. Match primes change the real value, not the MarketFoot value, so a player nobody trades stays at his purchase price (13 of `user_player`'s 19 players).

**Build.**
1. Show one decimal under 10% (`+0.3 %`, `−4.9 %`, `+62 %`). Show "0 %" only when the value hasn't changed at all. The tooltip gives the purchase price, the current value and the gap in €.
2. Use the same purchase price everywhere: `squad_members.acquired_value`, which is the price paid (or the submitted price for a Mercato order). The Composition, Capitaine, Transfert and Pronostics cards and the player panel already read it. Check that all five show the same figure for the same player.
3. **Decision needed from the client (blocks the rest):** should match primes also move the MarketFoot value? Only then will the percentages change after every matchday. The PRD says yes in §2 ("MarketFoot value changes for two reasons: real-life performance … and the market") but lists it as open in §24.5. If yes: the settlement applies each player's prime to `marketfoot_value` too (floor €500k), writes a `player_value_history` row, and the general ranking then reflects performance through squad value. This is a separate change; size it once the client answers.

## 4. The "Marché" date filter on every team tab

**Today.** The Mon équipe page (Composition, Capitaine and Bonus, one component `LineupManager`) shows, when "Marché" is selected, a period choice next to Valeur / Marché / Effectif: "Depuis le dernier mercato" or "Depuis le [date]". The **Transfert** and **Pronostics** tabs have the same Valeur / Marché / Effectif switch but **no period choice**. Their "Marché" always means "since the purchase", so the same player shows a different Marché figure from one tab to the next.

**Build.**
1. Move the period choice into one shared component (`MarketPeriodPicker` in `src/components/team/`) together with the calculation (`valueSince(member, period, date, lastMercatoAt)`), taken out of `lineup-manager.tsx`.
2. Use it in `LineupManager` (unchanged behaviour), `TransferManager` and `PredictionWorkspace`, placed the same way (right of the switch, in `.tm-switchbar`, so the pitch doesn't move).
3. The Transfert and Pronostics pages load what Mon équipe loads: the date of the last executed Mercato (`mercado_runs.executed_at`) and each owned player's MarketFoot value history (`player_value_history`, `value_kind = 'marketfoot_value'`). Pass both to the components.
4. Remember the chosen period between tabs (`sessionStorage`), so switching from Composition to Transfert keeps "Depuis le 01/12".
5. Check Capitaine on desktop and phone: it shares the component, so the picker should already be there. Confirm in the browser, and fix the layout if the sheet hides it on phones.
6. Check: same player, same period → same Marché figure on all four tabs.

## Order of work

1. §0: confirm the URL (no code).
2. §1 and §2: small, independent changes, one commit each.
3. §4: shared picker, then the two pages.
4. §3.1 and §3.2: display only. §3.3 waits for the client's answer.

Each step: `npx tsc --noEmit`, eslint on the changed files, `npm run test:rules` and `npm run test:database`, and a look at `/dev-preview/mercato` and the dev previews of the team tabs at 1440 px and 390 px.

## Questions for the client

1. Which address do you use? The current version is at `marketfootapp-fo5e.netlify.app`.
2. Should match primes also change a player's MarketFoot value (and so the percentage on the card and the general ranking)?
3. Should the admin still be able to see cancelled orders (behind a toggle, as planned), or hide them completely?
