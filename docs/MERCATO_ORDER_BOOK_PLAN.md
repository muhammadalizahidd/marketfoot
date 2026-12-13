# Mercato order book ("Carnet de transferts"): implementation plan

Date: 2026-12-13. Status: built on 13 Dec (uncommitted). Preview: /dev-preview/mercato (?stage=frozen|updated, ?vue=ordre). Open points §4 still with the client.

Sources: Figma "Team Page - Transfert MERCATO" (`UI/My Team/Team Page - Transfert MERCATO.png`, node 7:1370), the user's two
reference frames of 13 Dec (Carnet de transferts + Transferts form), PRD v1.3 §9.1 ("an order can be cancelled for as long as the
window is open, which frees a slot in the quota"), Game Rules v2 §06 and the tooltip list ("each bin icon: show 'delete'").

## 1. Why

During the Mercato a request is not a transfer: it sits in an order book until the window closes and can be deleted until then.
Today the Transfer panel shows only the "new transfer" form, with a small "Ordres Mercato en attente" card at the bottom
(names only, a text "Annuler" button, last 6 orders). The gamer cannot see what each order will cost or what budget is left, and
the cancel control is easy to miss.

## 2. Target

During the Mercato (`matchday.status = 'mercado'`) the Transfer panel has **two tabs**, under the blue header:

| Tab | Content | Figma |
|---|---|---|
| **Carnet de transferts** (default when at least one order exists) | One card per order, the help text, the estimated budget, "Ajouter un transfert" | reference image 1 |
| **Nouvel ordre** (default when the book is empty) | The existing 1-2-3 form (sell, buy, cost) and "Ajouter un ordre Mercato" | reference image 2 (exists) |

Outside the Mercato (free transfers, `status = 'open'`) nothing changes: no tabs, the form as today.

### 2.1 Header (both tabs)
- Title follows the tab: "Carnet de transferts" / "Transferts", with the existing help tip.
- Right badge: **MERCATO** (white pill, blue text) during the Mercato, as in Figma. The quota stays visible as the 4 segments under
  the title (`transfersAlreadyMade` of 4, orders + free transfers of the cycle), with the "n/4" tooltip on the segments.
- Tabs: a two-option segmented control directly under the segments, "Carnet (n)" and "Nouvel ordre". Arrow keys move between
  them, the selected tab is in the URL (`/transferts?vue=carnet|ordre`) so a refresh keeps it.

### 2.2 Carnet tab
One card per order of this Mercato, oldest first (the order in which they execute):

- **Position tag** top-left: Gardien / Défenseur / Milieu / Attaquant, coloured per position (reuse the position tag colours of
  the pitch: Défenseur lilac, Attaquant pink, etc.).
- **Bin icon** top-right (tooltip "Supprimer", `aria-label="Supprimer l’ordre {vendu} → {acheté}"`).
- Row 1: red down-arrow chip, sold player's jersey, `D. Cornelius`, his value at submission (`submitted_sold_value`).
- Row 2: green up-arrow chip, bought player's jersey, **bold** `N. Mendes`, bold value (`submitted_bought_value`).
- Footer row: "Coût estimé" and the signed amount = sold − bought − tax − commission (`submitted_*` columns), red when negative,
  green when positive. Tooltip on the amount: "Vente + x · Achat − y · Taxe (z %) − t · Commission − c".
- Names link to the player profile (PRD §26.1), the jersey/eye opens the quick profile, as elsewhere.

Under the cards (sticky footer, same as the form):
- Help text (Figma): "Les valeurs d’achat et de vente seront celles calculées en fin de mercato : un joueur acheté voit sa valeur
  augmenter de {impact} tandis qu’un joueur vendu voit sa valeur diminuer de {impact} (sauf composition initiale)."
  `{impact}` comes from the Barèmes (`impactBuy × mercadoSharePct / 100`, today 10 k€), not a literal. **Note:** the Figma text says
  20 k€, but the rule (Game Rules v2 §5.2, Barèmes) moves the value by (purchases − sales) × 20 000 ÷ 2 = 10 k€ per order.
  Showing 20 k€ would contradict what the execution does; confirm the wording with the client (open point O1).
- Mint card "Budget estimé après transfert :" = current budget + Σ estimated cost of the pending orders (the same "Mercato budget"
  the database checks in `submit_mercado_order`), green/red.
- Primary button "Ajouter un transfert": switches to the Nouvel ordre tab. Disabled with the reason underneath when the quota
  is spent ("4 transferts utilisés"), when the window is closed, or when no matchday is in its Mercato.

Empty book: a dashed card "Aucun ordre pour ce mercato." and the same "Ajouter un transfert" button.

### 2.3 Deleting an order
- Click the bin → inline confirm inside the card ("Supprimer cet ordre ? Il libère un transfert." · Supprimer / Garder), so a
  misclick does not drop an order. Escape or Garder closes it.
- Confirm calls the existing `cancelMercadoTransfer` server action (`cancel_mercado_order` RPC, which already checks the owner,
  status `pending`, stage `open` and the closing time). No database change.
- On success: the card slides out, the quota segments and the estimated budget update, toast "Ordre supprimé : 1 transfert
  libéré." On failure: the existing message ("mercato fermé…") inside the card.
- While the request runs the bin shows a spinner and the other bins stay usable.

### 2.4 Window states
| Stage | Carnet | Nouvel ordre |
|---|---|---|
| `open`, before `mercato_closes_at` | bins active, button active | form active |
| `open` past closing time, `frozen` | no bins, info "Le mercato est fermé : les ordres sont en cours d’exécution." | tab disabled, same reason |
| `updated` (executed) | cards show a status chip "Exécuté" (healthy) or "Rejeté" (with reason); final amounts from `mercado_order_executions.budget_delta` | tab disabled |
| `thawed` / status `open` | tabs disappear; executed orders appear in the transfer history (unchanged) | normal free-transfer form |

### 2.5 After submitting an order
"Ajouter un ordre Mercato" success → switch to the Carnet tab, new card highlighted for 2 s, form reset. Keeps the gamer in the
book where they can review or delete.

### 2.6 Mobile (< 1100 px)
The panel is already a bottom sheet. Tabs sit under the header; the card list scrolls; the mint card and the button stay pinned
at the bottom (same as the reference frames, which are the mobile sheet). Touch targets ≥ 44 px for the bin.

## 3. Work items

### O1. Data for the cards (`src/app/(app)/transferts/page.tsx`)
- Orders query: drop `.limit(6)` (max 4 pending + history of the window is small), order by `created_at` ascending, and select
  `submitted_sold_value, submitted_bought_value, submitted_tax, fixed_commission, status`, both players'
  `position, club_id, clubs(name)`, and for executed orders `mercado_order_executions(outcome, budget_delta, reason)`.
- Pass `mercatoStage` (`open | frozen | updated`) and `impactPerOrder` (from Barèmes) to `TransferManager`.
- Extend `MercadoOrderView`: `position`, `soldClub`, `boughtClub`, `soldValue`, `boughtValue`, `tax`, `commission`,
  `estimatedCost`, `outcome?`, `finalDelta?`.

### O2. Components (`src/features/transfers/`)
- `order-book.tsx` (client): the card list, empty state, inline delete confirm, footer help text + estimated budget + button.
  Uses `useActionState(cancelMercadoTransfer)` per card (or one with the order id in state) and `useOptimistic` to remove the card
  immediately, restoring it on error.
- `order-card.tsx`: one card (position tag, two rows, cost, bin).
- `transfer-panel-tabs.tsx`: the segmented control, synced with `?vue=` through `useSearchParams` + `router.replace` (no reload).
- `transfer-manager.tsx`: render the tabs and pick the body (`OrderBook` or the existing form) when `mode === "mercado"`; remove the
  old "Ordres Mercato en attente" card; switch to the Carnet after a successful submit (watch `state.success`); badge MERCATO.
- Reuse: `getJerseyImage`, `initialSurname`, `formatCompactEuro`, `PlayerLink`, `HelpTip`, the existing toast/alert classes.

### O3. Styles (`src/app/team.css`, mobile rules in `mobile.css`)
- `.tm-tabs` segmented control, `.tm-order-card`, `.tm-order-tag--{GK,DF,MF,FW}`, `.tm-order-row`, `.tm-order-arrow--out/--in`
  (red/green tinted circle), `.tm-order-cost`, `.tm-order-bin`, `.tm-order-confirm`, `.tm-mercato-badge`.
- Values taken from the Figma frame with the figwright plugin (radius, padding, font sizes, tag colours), not read off the PNG.
- Remove the unused `.orders-list-mini`, `.order-row-mini`, `.cancel-order-btn` rules from `globals.css`.

### O4. Server action wording (`src/features/transfers/actions.ts`)
- `cancelMercadoTransfer`: success message "Ordre supprimé : 1 transfert libéré.", revalidate `/transferts` and `/mon-equipe`.
  Error mapping unchanged. No SQL change.

### O5. Tests and checks
- Rules: a small pure helper `estimateOrderCost(order)` / `estimateMercatoBudget(budget, orders)` in `src/rules/transfers.ts` with
  unit tests matching `submit_mercado_order`'s budget check (same formula as the DB).
- Database: existing `cancel_mercado_order` tests already cover owner/stage/closing time; add one: cancelling frees a quota slot
  (`assert_transfer_allowed` accepts a 4th order after a cancel).
- Manual at 1440, 1280 and 390 px: empty book, 1 order, 4 orders (quota full), delete + confirm, delete during `frozen` (no bin),
  after execution (chips), back to free transfers (no tabs). `npx tsc --noEmit`, lint on changed files, rules + database suites.
- Visual compare against the Figma frame (headless screenshot loop from the figma-pixel workflow).

## 4. Open points for the client
1. **O1 – help text amount:** Figma says 20 k€, the rule gives 10 k€ per order in the Mercato (half of the free-transfer impact).
   Plan: show the Barèmes figure (10 k€) unless the client wants the Mercato impact itself changed to 20 k€ (Barèmes
   `mercadoSharePct` 100).
2. **Commission:** the card's "Coût estimé" includes the €100,000 commission per order (still pending, see MERCATO_CYCLE_PLAN §4.1).
3. **Delete confirmation:** the plan adds an inline confirm; Figma shows a bin only. Drop the confirm if the client prefers a
   one-click delete.

## 5. Order and size
O1 + O2 + O3 + O4 in one change (M), then O5. No migration, no deploy dependency on the database.
