# Plan: replace the QA season's fixtures with the real Ligue 1 2026/27 results

Status: **applied on 6 Dec 2026, with one change from steps 2–3 below.** The database refused to undo the J1–J3 settlements (`DEPENDENT_ACTIVITY_REQUIRES_REPLAY`): budget resets, initial allocations and transfers were booked after them, so undoing them would make balances wrong. You chose to **keep J1–J3 settled as paid**. The final run therefore skipped steps 2–3 and kept J1–J3 as `settled`. The data file is `scripts/data/ligue1-2026-27-results.txt`, the loader is `scripts/load-real-results.ts`, and the backup is `backups/results-2026-12-06T11-32-44-478Z.json`.

You chose to replace the QA season's fixtures; this plan does not create a new season.

## 1. The real results

- **Played so far:** 114 matches. J1–J12 are complete (9 each) and J13 has 6 of 9 played. Troyes–Lyon, Rennes–Brest and Marseille–Nice are today (6 Dec) and have no score yet.
- **Sources:**
  - dates, kick-off times and matchday numbers: [foot-actu.com](https://www.foot-actu.com/ligue-1/calendrier-resultats-ligue-1) for J1–J12 and [guidesportif.fr](https://www.guidesportif.fr/football/ligue-1/calendrier) for J12–J13;
  - cross-check: the [Wikipedia 2026–27 Ligue 1](https://en.wikipedia.org/wiki/2026%E2%80%9327_Ligue_1) results grid.
- **Check:** all 114 scores agree between the two sources. The points they produce match the official table for all 18 clubs (PSG 32, Paris FC 24, Monaco 23 … Le Havre 5).
- **Missing kick-off times:** most J12–J13 matches have none in the sources, so they get 20:45 Paris time.

## 2. What is in the QA season now

- **Matchdays:** 4, all made up.
  - J1–J3 are **settled**: 3 settlements, gamer earnings booked in `financial_ledger`, 291 player stat lines, 5 pronostics, honours and ranking snapshots.
  - J4 is **closed**, with no scores.
- **Other data tied to the matchday rows:** squads, transfers, Mercato runs, captain picks and squad snapshots. These rows are **kept**, so all of that stays linked.

## 3. Steps (one transaction, after a backup)

1. **Backup** `matchdays`, `matches`, `player_match_stats`, `predictions`, `prediction_results`, `matchday_settlements`, `financial_ledger`, `gamer_finances`, `players` and `ranking_snapshots` to `backups/`.
2. **Undo the 3 settlements**, J3 then J2 then J1. This uses the app's own `rollback_matchday_settlement`, the same function as the admin's "Annuler le règlement" button, with the reason "Remplacement par les vrais résultats Ligue 1 2026/27".
   - Gamer budgets, pronostic points, honours and player value changes from those 3 days are reversed. Every gamer is back to the money they had before J1.
   - The undo is recorded: the settlements are marked reverted, not deleted.
3. **Put the imported player values back.** The undo restores some players' `real_value` to what it was before J1, which would overwrite this morning's import. Every active player's `real_value` is set back to their imported value.
4. **Remove the made-up match data** for J1–J4:
   - the 291 player stat lines and the 5 pronostics on fixtures that never happened;
   - the 36 made-up matches.
5. **Insert the real fixtures:**
   - J1–J4 reuse the existing matchday rows, with their dates moved to the real ones (21 Aug → 13 Sep);
   - J5–J13 are created;
   - 117 matches in all: 114 with scores and 3 for today with no score.
6. **Matchday statuses:**
   - J1–J12 and J13 become **closed**: the results are in, but they are **not settled**, because settling needs per-player stats (goals, cards, minutes…). Those stats are not in the public sources and would have to be entered in the admin "Saisie" pages.
   - Each matchday's open/close window is set to the 3 days before its first kick-off.
7. **Verify, then commit:**
   - 117 matches; every club plays once per matchday; the points table equals the official one;
   - no remaining stats or pronostics on deleted matches;
   - gamer budgets match their pre-J1 ledger.

   Then check the Ligue 1 page (strip, classement, J13) and Classements as the QA user.

## 4. Consequences to accept

- **Classements:** the gamer ranking goes back to its pre-J1 state (everyone on their starting budget plus or minus transfers). It stays there until matchdays are settled with player stats.
- **Pronostics:** the 5 test pronostics and their points disappear.
- **Mon équipe:** player "form" and the per-match performance history for J1–J4 become empty, because they came from the made-up stat lines.
- **Undo:** everything can be undone from the backup.
