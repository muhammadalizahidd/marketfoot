# Plan: import "Fichier_Ligue_1_Joueurs_simplifie.xlsx" into the players database

Status: **decisions taken, waiting for the go-ahead** (6 Dec 2026). Nothing has been written to the database yet.

## 1. What the file contains

One sheet, `Joueurs`, 501 rows, 4 columns:

| Column | Example | Notes |
|---|---|---|
| Club | `PSG`, `Stade Brestois 29`, `Le Mans` | 18 clubs, 23–35 players each |
| Joueur | `Dembélé O.` | surname + first-name initial; 30+ rows are written the other way round (`A. Mille`), some have double initials (`Todibo JC.`, `Zohouri G.N.`) |
| Poste | `G` / `D` / `M` / `A` | 47 / 169 / 158 / 127 |
| Valeur calculée (M€) | `18.86203570627215` | 2.00 M€ to 18.86 M€, median 4.39 M€, total 2 589 M€ |

Data issues found:
- **Duplicate:** `Zaddy Y.` (AJ Auxerre, M) appears twice with almost the same value (2.861 / 2.860 M€). It will be imported once.
- **Same name, different clubs:** `Touré I.` (Monaco, Lorient) and `Camara A.` (Paris FC, Nice). These are treated as two different players.
- **No first names:** the file only gives initials, so new players get `first_name = "O."` and `last_name = "Dembélé"`. The app already shows players as "O. Dembélé" (`initialSurname`), so the display is the same as for typed names.

## 2. What the database contains now (hosted test project)

- 19 clubs: the same 18 as the file, plus a test club, `Noisy`, with no players.
- 99 players: 97 real ones plus 2 test players (`Zz Testplayer` and `Zz Secondtest`). Their values are round numbers between 0.5 M€ and 22 M€.
- Players are referenced in many places, including squads (92 players), match stats (97), value history (126 rows), transfers, Mercato orders and settlements. **Existing players therefore cannot be deleted.** They can only be updated or deactivated (`is_active = false`).
- Each player has three value columns: `vm_value` (the reference value), `marketfoot_value` (the in-game price) and `real_value`. Season rosters also store a `start_value` in `season_players`.
- One season is **active**: `QA Season 2026/2027`. It has squads, settlements and Mercato history.

### How the file matches existing players

A first pass matched 43 of the 501 file rows to existing players by surname. That pass has false positives: `Camara L.` matched Mahdi Camara and `Sissoko O.` matched Ibrahima Sissoko. The real import will therefore match on **surname + first initial**, ignoring accents. Rows that are still ambiguous go into a review list and are not guessed.

- About 40 existing players will be **updated**. About 20 of them change club in the file, for example Gouiri: Rennes → Marseille, Chevalier: Lille → PSG, Wahi: Lens → Nice.
- About 460 rows are **new players**.
- 56 existing players are **not in the file**, including Donnarumma, Barcola, Greenwood, Cherki, Lacazette, David and the 2 test players.

## 3. Mapping

| File | Database |
|---|---|
| `PSG` / `Lens` / `Monaco` / `Rennes` / `Lyon` / `Marseille` / `Lille` / `Nice` / `Lorient` / `Troyes` / `Le Mans` | Paris Saint-Germain / RC Lens / AS Monaco / Stade Rennais FC / Olympique Lyonnais / Olympique de Marseille / Lille OSC / OGC Nice / FC Lorient / ESTAC Troyes / Le Mans FC |
| `Stade Brestois 29`, `Strasbourg`, `Toulouse FC`, `Paris FC`, `AJ Auxerre`, `Angers SCO`, `Le Havre AC` | same name |
| Poste `G` / `D` / `M` / `A` | `GK` / `DF` / `MF` / `FW` |
| Valeur (M€) | × 1 000 000, stored as given. The column keeps cents, so 18.86203570627215 M€ becomes 18 862 035.71 €. |

## 4. Decisions (answered 6 Dec 2026)

- **A. Season:** the **active QA season** (`QA Season 2026/2027`). Prices change at once, so gamers' squad values and rankings move.
- **B. Players not in the file (56):** they are **deactivated**. In every gamer squad that holds one, the player is **replaced by another player of the same position** (a lost defender becomes another defender), so each squad stays complete (19 players: 3 GK, 6 DF, 5 MF, 5 FW).
- **C. Values:** taken **as they are in the file**, with no rounding beyond the cent the column stores.
- **D. Club changes:** **trust the Excel.** The roughly 20 players at a new club are moved.

### How a replacement is chosen (decision B)

For each squad member whose player is deactivated:
1. **Candidates:** active players of the **same position** who are not already in that squad.
2. **Club limit:** keep the rule of at most **4 players per club** (`squad.maxPlayersPerClub`), counted after the club moves in D.
3. **Value:** pick the candidate whose new value is **closest to the departing player's current value**, so the squad's total value moves as little as possible. Ties are broken by surname.
4. **What carries over:** the replacement takes over the slot's `is_starter`, `is_captain` and `is_initial` flags. `acquired_value` becomes the replacement's new value. The gamer's **budget is not touched** and no transfer, tax or Mercato quota is recorded, because this is an admin correction, not a market move.
5. **Captain picks:** captain picks for **current or future** matchdays move to the replacement. Past captain picks, match stats, settlements and transfers stay as they were, because they are history.

The club moves in D can also push an existing squad over 4 players from one club. Those squads get the same treatment: the extra player with the lowest value is swapped for a same-position player from another club.

## 5. Steps

1. **Back up first.** Export `players`, `season_players`, `squad_members`, `captain_assignments` and `player_value_history` to `backups/players-2026-12-06.json`, so every change can be undone.
2. **Dry run.** A script, `scripts/import-players-xlsx.ts`, reads the file and writes a report without touching the database. The report lists:
   - updated players: old → new value and club;
   - new players;
   - deactivated players;
   - every squad replacement: gamer, out → in, and the squad's value before → after;
   - ambiguous name matches, which are not guessed.

   You check the report.
3. **Apply in one transaction.** This goes through the Supabase pooler, using the same access as the migrations.
   - Update matched players: club, position, `vm_value`, `real_value` and `marketfoot_value`, with a `player_value_history` row (reason `import xlsx 2026-12-06`) for every value that changes.
   - Insert the new players.
   - Deactivate the missing players.
   - Make the squad replacements and move the captain picks.
   - Update the QA season roster (`season_players`: `club_id` and `start_value`) for every player in the file, and remove the deactivated players from it.
   - Write one `admin_audit_log` entry with the counts.

   If any step fails, nothing is kept.
4. **Verify.** Check:
   - 500 active players, with each club's count matching the file;
   - every squad has 19 players in the 3/6/5/5 shape and no more than 4 from one club;
   - no squad holds an inactive player.

   Then screenshot Joueurs, a club page, Mon équipe and Classements as the QA user.
5. **Keep the script** in `scripts/` so a later version of the same file can be re-imported. Players already present are then updated by name, not duplicated.
