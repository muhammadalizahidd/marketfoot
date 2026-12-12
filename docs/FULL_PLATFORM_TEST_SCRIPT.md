# MarketFoot — full platform test script (admin → gameplay)

Date: 2026-12-08. One script, run top to bottom, one step at a time. Every button is written **Français / English**.

**The app is French only.** The French text is exactly what you see on screen (taken from the code). The English after the `/` is only a translation to help you; it does not exist in the app.

**How to use it:** do a step, tick `[ ]`, and write what you saw if it differs from "Expected". Stop at the first step that fails: later steps depend on it. Steps marked **(neg)** are on purpose wrong inputs, and the app must refuse them.

---

## 0. Before you start

| # | What | Why |
|---|---|---|
| 0.1 | Use a **test environment**, never the production database. | The script creates, settles and rolls back money. |
| 0.2 | Do **not** run it on the hosted QA season that holds the real L1 J1–J13 results. | Validating a new season makes it the current one, and settlement and rollback change rankings. Use a copy of the project, or back up first (`backups/`). |
| 0.3 | Prepare 4 accounts: **ADMIN** (an admin e-mail), **GAMER A** (main player), **GAMER B** (second player, used for friends and Mercato), **GAMER C** (throwaway, used for ban / reset / delete). Use real inboxes you can read. | Several steps need two or three managers. |
| 0.4 | Use two browsers (or one normal + one private window): one for ADMIN, one for the gamers. | Avoids logging in and out all the time. |
| 0.5 | Test season name: `TEST 2026/2027`. Use 4 clubs only if you want it short (needs at least 2; for a full squad of 19 you need enough players, see 2.6). | |

Reference values: 19 players = 3 GK + 6 DF + 5 MF + 5 FW; 11 starters + 8 bench; max 4 players per club; captain max 6 times per player; 4 transfers per cycle; start budget 100 M€ (default, editable in Barèmes).

---

## PART A — ADMIN: first access and look around

| # | Do | Button / place (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| A1 | Open `/connexion`, log in with the ADMIN account. | **Se connecter / Log in** | Lands on the game. Header has **Hall of Fame** and the avatar menu. | [ ] |
| A2 | Open `/admin`. | URL | Admin console opens. A non-admin account must not get in (see Z1). | [ ] |
| A3 | Look at the admin menu. | **Dashboard / Dashboard**, **Saisie / Data entry**, **Saison / Season**, **Mercato / Transfer window**, **Managers / Managers**, **Barèmes / Scales (rates)**, **Paramètres / Settings** | 7 entries, the current page is highlighted. | [ ] |
| A4 | Open **Dashboard / Dashboard**. | | Cards: **Inscrits / Registered**, **En ligne / Online**, **Nouveaux inscrits cette semaine / New sign-ups this week**; blocks **Journée en cours / Current matchday**, **À traiter / To do**, **Activité récente / Recent activity**. With no season: **Créer ou valider une saison / Create or validate a season**. | [ ] |

---

## PART B — ADMIN: Barèmes (rules) before the season exists

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| B1 | Open **Barèmes / Scales**. | menu | Three tabs: **Général / General**, **Primes / Primes (earnings)**, **Palmarès / Honours**. | [ ] |
| B2 | Tab **Général**: read the fields. | | **Budget de départ (€) / Starting budget**, **Part des primes au budget / Share of primes to budget**, **Part du compte bloqué / Blocked-account share**, **Gain par bon pronostic (€) / Gain per correct prediction**, **Part des pronostics au budget**, **Valeur minimale d'un joueur (€) / Minimum player value**, **Impact achat / vente (€) / Buy / sell impact**, **Impact sur la valeur réelle (€)**, **Part appliquée au mercato / Share applied by the Mercato**, **Commission fixe par ordre Mercato (€) / Fixed commission per Mercato order**, **Nombre de transferts entre 2 journées / Transfers between 2 matchdays**, **Joueurs d'un même club / Players from the same club**, **Gel avant le coup d'envoi (heures) / Freeze before kick-off (hours)**, **Maximum par joueur / Maximum per player** (captain), **Multiplicateur / Multiplier**, tax table **Taxe de transfert** (**Journée / Matchday**, **Taux % / Rate %**), bonus list **Liste des bonus** (8 bonuses, **Active / Enabled**, **Max / saison**). | [ ] |
| B3 | Change **Budget de départ** to a value (e.g. 100 000 000), click **Enregistrer les barèmes / Save the scales**. | | Success message. Reload: the value stays. | [ ] |
| B4 | (neg) Enter a negative number or a rate above 100 %, save. | **Enregistrer les barèmes** | Refused with an error. | [ ] |
| B5 | Tab **Primes**: check the sections **Primes positives / Positive primes**, **Primes négatives / Negative primes**, **Performance d'équipes… / Team performance**, **Temps de jeu / Playing time**, **Pondération (temps de jeu) / Weighting**: **But / Goal**, **Passe décisive / Assist**, **Pénalty réussi / Penalty scored**, **Clean Sheet**, **Bonus 3 buts / Hat-trick bonus**, **Arrêts du gardien / Goalkeeper saves**, **Bonus 8 arrêts**, **Carton jaune / Yellow card**, **Carton rouge / Red card**, **CSC / Own goal**, **Pénalty raté / Penalty missed**, **Par but encaissé / Per goal conceded**, **Match non joué / Match not played**. Change one value (e.g. goal for a forward), save. | **Enregistrer les barèmes** | Saved. Note the new value, you will check it on a match sheet in Part H. | [ ] |
| B6 | Tab **Palmarès**: check the honours table (**Rang / Rank** 1st … 51st–100th by category) and **Images des trophées / Trophy images**. | | Points table matches the PRD (1st overall = 300). | [ ] |
| B7 | **Trophy image:** click an image, choose a PNG/JPG/WebP/SVG under 1.5 MB. | click on image / **Image d'origine / Original image** | New image appears. (neg) a file over 1.5 MB or a PDF is refused. | [ ] |
| B8 | **Historique des versions / Version history**: find your save, click **Restaurer / Restore**, confirm **Restaurer**. | | Old values come back; a new version line appears. Put your values back afterwards. | [ ] |

---

## PART C — ADMIN: create and prepare the season

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| C1 | Open **Saison / Season**. | menu | List with columns **Saison / Season**, **Période / Period**, **Équipes / Teams**, **Utilisateurs / Users**, **Statut / Status**; search **Rechercher une saison / Search a season**; filters **Date de début / Start date**, **Statut**. | [ ] |
| C2 | Click **Créer une saison / Create a season**. | button top right | A window opens with 3 parts: **1. Informations**, **2. Partir d'une saison existante / Start from an existing season**, **3. Choix des équipes / Choose the teams**. | [ ] |
| C3 | (neg) Leave the name empty or use 2 letters, click **Créer / Create**. | **Créer** | Refused (name needs 3+ characters). The button stays grey until 2 teams are chosen. | [ ] |
| C4 | (neg) Put an end date before the start date. | **Enregistrer en tant que brouillon / Save as draft** | Error: "La date de fin précède la date de début." | [ ] |
| C5 | Fill **Nom / Name** = `TEST 2026/2027`, **Début / Start**, **Fin / End**. Under part 3 tick at least 2 teams (or type a name in **Ajouter une équipe / Add a team** and click **Ajouter « … » / Add "…"** to make a promoted club). Leave part 2 on **Aucune / None**. Click **Enregistrer en tant que brouillon**. | | Season created as a draft (this used to fail on a hidden field: fixed 7 Dec, confirm). Counter shows "n équipes sélectionnées". | [ ] |
| C6 | (neg) Try the same name again. | **Créer** | Error: name probably already used. | [ ] |
| C7 | Optional: create a second season with **Partir d'une saison existante** → pick one, tick **Reprendre les équipes / Take the teams**, **Reprendre les effectifs / Take the squads**, choose **Valeur de fin de saison / End-of-season value** or **Valeur des joueurs de début de saison / Start-of-season value**. | **Créer** | Teams and squads copied. Delete it afterwards (C16). | [ ] |
| C8 | Open your draft season from the list. | click the row | Page with the name, a status chip, dates, **Équipes (n) / Teams**, a club panel on the right. | [ ] |
| C9 | Change the name or dates. | **Enregistrer / Save** or **Enregistrer en tant que brouillon** | Saved. | [ ] |
| C10 | Add a team: in **Ajouter une équipe**, pick a club, or **Ajouter une nouvelle équipe / Add a new team**. | search box | Team appears in the grid. | [ ] |
| C11 | Remove a team with `×`, confirm **Retirer / Remove**. | `×` | Team and its season squad removed. Add it back. | [ ] |
| C12 | Click a team (or the pencil `✎` **Modifier / Edit**). Change **Nom complet / Full name**, **Abréviation / Short name** (max 8 letters). Upload a crest: **Choisis un fichier ou dépose le ici / Choose a file or drop it here**. | **Enregistrer l'équipe / Save the team** | Saved; crest shows. | [ ] |
| C13 | Roster of the selected team. Click **Ajouter un joueur / Add a player**, pick an existing player or create **Nouveau joueur / New player** (**Prénom**, **Nom**, **Poste / Position** G-D-M-A, **Valeur (€) / Value**), click **Ajouter / Add**. | **Ajouter** | Player in the roster list. If the player belongs to another club the app asks **Êtes-vous sûr de vouloir déplacer… / Are you sure you want to move…** → **Confirmer / Confirm** or **Annuler / Cancel**. | [ ] |
| C14 | (neg) Enter a value below the minimum (500 000). | **Enregistrer l'effectif / Save the squad** | Refused. | [ ] |
| C15 | Edit a name, position or value in the table, click **Enregistrer l'effectif**. Remove a player with `×`, confirm **Retirer**. | | Saved / removed. | [ ] |
| C16 | In the season list, delete the optional copy: **Supprimer / Delete**, confirm. | | Season removed. | [ ] |
| C17 | **Build enough players.** For a full game you need per club: at least 3 GK, 6 DF, 5 MF, 5 FW (and 19 players per gamer overall, max 4 per club, so 5+ clubs recommended). Add players until the team builder in Part D can be completed. | | Roster counts reach 19+ across clubs. | [ ] |
| C18 | Click **Valider / Validate**, confirm **Valider**. | bottom of the season page | Message "Saison validée : elle est maintenant en cours." Status chip becomes in progress; the season becomes the current one. | [ ] |
| C19 | (neg) Try to validate a season with fewer than 2 teams. | | Error "Sélectionnez au moins 2 équipes avant de valider." | [ ] |

---

## PART D — ADMIN: matchdays and fixtures (Saisie)

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| D1 | Open **Saisie / Data entry**. | menu | Title "Saisie · TEST 2026/2027". Strip of **J1 … J34** buttons. Three cards **Journées / Matchdays**, **Matchs / Matches**, **Déroulé / Schedule**. If you have several seasons a **Saison** drop-down appears. | [ ] |
| D2 | Click **J1**. | | One row per match (n°, date, time, **Équipe domicile / Home team**, **Équipe extérieure / Away team**). | [ ] |
| D3 | Fill 2 matches: **date**, **heure / time**, home team, away team. Set the first match **in the future by more than 2 hours** (for tests in Part E) and the second one **a few minutes ahead** if you want to test the freeze. | | Fields filled. | [ ] |
| D4 | In **Déroulé**: read **Gel avant le coup d'envoi / Freeze before kick-off** (shows 2 h, read only). For J2 onward: **Mercato avant Jn — mode** (default / automatic / manual) and **Ouverture du mercato**, **Fermeture du mercato**, **Transferts directs** (date + time each; defaults count from the previous matchday's last match). J1 shows "Pas de mercato avant la première journée". | | Fields accept dates. | [ ] |
| D5 | Click **Enregistrer / Save**. | bottom left | Success; reload keeps all values. Mercato text "Mercato avant Jn, après le règlement de Jn-1. Ouverture prévue le …". | [ ] |
| D6 | (neg) Same team as home and away, a team used twice on the same day, or a row with a missing date, time or team. | **Enregistrer** | Refused: "Une équipe ne peut pas jouer contre elle-même." / "…qu'un match par journée." / "Chaque match doit avoir une date, une heure et deux équipes." Nothing is half-saved. Also: (neg) the Mercato closing before its opening is refused. | [ ] |
| D7 | Click **Reporter / Postpone** on one match. In the window enter **Nouvelle date / New date** and **Heure / Time** (or leave empty), click **Reporter**. | window **Reporter le match / Postpone the match** | The match shows **Reporté**. It will be excluded from predictions and settlement. | [ ] |
| D8 | Delete a match with `×` (**Supprimer le match**), confirm **Supprimer**. | | Match removed (only possible if it has no match sheet). Re-create it. | [ ] |
| D9 | Do the same for J2 (at least 2 matches) so that you can test the second matchday later. Do **not** publish J2 yet: a matchday can only be published once the previous one is no longer open (error "Publication impossible : une journée précédente est peut-être encore ouverte."). | | | [ ] |
| D10 | On J1, click **Publier / Publish**, confirm **Publier**. | bottom right | Message "Journée 1 publiée : les managers peuvent composer leur équipe." The button becomes **Publier (règlement)** later. | [ ] |

---

## PART E — GAMER A: sign up and build the team

Use the gamer browser.

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| E1 | Open the home page `/` (logged out). | | Landing page: header **Le jeu / The game**, **Le marché / The market**, **Ligue 1**, **Connexion / Log in**, **Créer mon équipe / Create my team**; footer links **CGU / Terms**, **Confidentialité / Privacy**, **Mentions légales / Legal notice**, **Hall of Fame**. | [ ] |
| E2 | Click **Commencer mon recrutement / Start my recruitment** or **Créer mon équipe**. | | Sign-up form "Créez votre équipe". | [ ] |
| E3 | (neg) Password under 8 characters. | **Créer mon compte / Create my account** | Refused ("Au moins 8 caractères"). | [ ] |
| E4 | Fill **Pseudo / Username**, **Adresse e-mail / E-mail**, **Mot de passe / Password**. Use **Afficher le mot de passe / Show password** / **Masquer le mot de passe / Hide password** once. Click **Créer mon compte**. | | Account created. Confirm the e-mail if asked (check the inbox). The notice "Jeu gratuit et récréatif…" is visible. | [ ] |
| E5 | (neg) Sign up again with the same e-mail or username. | **Créer mon compte** | Refused. | [ ] |
| E6 | Log out and test **Continuer avec Google / Continue with Google** only if Google is configured. | | Goes to Google and returns. | [ ] |
| E7 | If asked: **Choisissez votre pseudo / Choose your username** → **Continuer / Continue**. | | Goes to team creation. | [ ] |
| E8 | On `/onboarding` you see "Choisissez vos 19 joueurs / Choose your 19 players". Use filters **Rechercher / Search** (placeholder "Nom du joueur"), **Club**, **Poste / Position** (**Tous / All**, **Gardien**, **Défenseur**, **Milieu**, **Attaquant**), **Prix max / Max price**. | | List filters correctly. | [ ] |
| E9 | Pick players: 3 GK, 6 DF, 5 MF, 5 FW. Watch the budget bar. | | Budget decreases. A player over budget or a 5th player of one club is blocked. | [ ] |
| E10 | (neg) Try to submit with fewer than 19 players. | **Créer mon équipe / Create my team** | Refused. | [ ] |
| E11 | Complete the 19 and click **Créer mon équipe**. | | Redirect to **Mon équipe / My team**. Note: if the first matchday is frozen the squad only plays from the next one (message "Ton équipe jouera à partir de la journée N"). | [ ] |

---

## PART F — GAMER A: My team (Mon équipe)

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| F1 | Look at the page. | | Header with the **Next match in…** countdown; pitch 1-4-3-3 plus bench; tabs **Composition**, **Capitaine / Captain**, **Transfert / Transfer**, **Pronostics / Predictions** (**Pronos** on mobile); left or right sidebar with **Mon effectif / My squad**, **Budget**, **Classement général / Overall ranking**, **Top Achats / Top buys**, **Top Ventes / Top sells**, **Tout voir / See all**. | [ ] |
| F2 | Use the display selector above the pitch: **Valeur / Value**, **Marché / Market** (period **Depuis le dernier mercato / Since the last Mercato** or a date) and **Effectifs / Owners**. | | Numbers under the shirts change. | [ ] |
| F3 | Click a **shirt**. | | Opens the club page (tooltip "see the club profile"). | [ ] |
| F4 | Click a **player name** / the eye `👁` (**Voir le profil rapide / See quick profile**). | | Quick panel with stats; **Voir la fiche complète / See the full profile** goes to the player page. | [ ] |
| F5 | **Substitution:** click a starter, then a substitute of the **same position**. | | They swap and the change saves (message "Enregistrement des modifications…"). | [ ] |
| F6 | (neg) Click a substitute first, or pick a substitute of another position. | | Message "Choisissez d'abord un titulaire à remplacer." / "Le remplaçant doit jouer au même poste…". | [ ] |
| F7 | Tab **Capitaine**. Select one starter; the button **Valider / Confirm** turns active. Check the counter (e.g. 0/6). Click **Valider**. | | Captain set. The counter shows 1/6 afterwards. | [ ] |
| F8 | (neg) Try to pick a substitute as captain. | | Refused ("Le capitaine doit être titulaire."). | [ ] |
| F9 | Open the **Bonus** panel (open by default on Composition). You see 8 bonuses: **Football champagne**, **Caviar en stock**, **La chatte à Dédé**, **Here we go**, **Sorti du frigo**, **Prime time**, **Draps propres**, **Le Cholismo**. Pick one. | click on the bonus | The chosen bonus is highlighted. Help text "Play one bonus per matchday…". You can change it before the lock. | [ ] |
| F10 | Tab **Pronostics**. Click **1 / N / 2** for each match (labels **Victoire à domicile / Home win**, **Match nul / Draw**, **Victoire à l'extérieur / Away win**). Use `‹` `›` (**Journée précédente / suivante**) to change matchday. | | Your pick is blue and saves. The postponed match shows **Match reporté** and cannot be picked. | [ ] |
| F11 | (neg) Change a pick for a match that has already started. | | Refused, tooltip "your prediction can no longer be changed". | [ ] |
| F12 | Tab **Transfert** (free transfer, window closed): in "Le joueur que tu vends / The player you sell" pick one of yours, in "Le joueur que tu achètes / The player you buy" pick another (same position). Check **Prix de vente / Sale price**, **Prix d'achat / Purchase price**, **Coût du transfert / Transfer cost** (tax), **Budget après transfert / Budget after transfer**. Click **Valider / Confirm** (or **Valider le transfert**). | | Transfer done. Budget and squad update. Counter shows 1/4. | [ ] |
| F13 | (neg) Buy a player you cannot afford. | | Button greyed, **Budget insuffisant / Insufficient budget**. | [ ] |
| F14 | (neg) Try to sell a player whose match starts in under 2 hours. | | Message "Ton joueur est gelé…" (frozen team). | [ ] |
| F15 | Make 4 transfers, then try a 5th. | | The 5th is refused (quota 4). | [ ] |
| F16 | Sidebar **Tout voir** on Top Achats / Top Ventes. | | Opens Players, speculation view. | [ ] |

---

## PART G — GAMER B (second account) and friends

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| G1 | Repeat E2–E11 for GAMER B (different players). | | Second team created. | [ ] |
| G2 | As GAMER B make different predictions, captain and bonus. | | | [ ] |
| G3 | As GAMER A open your profile (avatar → **Mon profil / My profile**), tab **Amis / Friends**. Type B's username in "Ajouter un pseudo…" and click **Ajouter aux amis / Add to friends**. | | B appears in the table. | [ ] |
| G4 | Use **Filtrer mes amis par pseudo / Filter my friends by username**, and **Effacer la recherche / Clear the search**. Change the period (**Général / Overall**, **Phase aller / First half**, **Phase retour / Second half**, **Journée / Matchday**). | | Table updates. Your own row is in the list. | [ ] |
| G5 | (neg) Add yourself or a username that does not exist. | | Refused. | [ ] |

---

## PART H — ADMIN: entering results (Saisie → match sheet)

Move the match kick-off to the past (edit the date/time in Saisie → **Enregistrer**) so the match can be entered.

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| H1 | In Saisie, on J1 the match button shows **Saisir / Enter** once the match is in the past. Click it. | **Saisir** | Match sheet page: score boxes and one table per team (**Titulaires / Starters**, **Remplaçants / Substitutes**). | [ ] |
| H2 | Click **Pré-remplir avec les joueurs des deux clubs / Pre-fill with the players of both clubs**. | | All roster players are added to the sheet. For a team with history in this season, 11 likely starters are marked (message says so). Otherwise all are substitutes. | [ ] |
| H3 | Type the score (home / away). | | Primes column shows live amounts. | [ ] |
| H4 | For each team make sure there are **exactly 11 starters**: use the **↑** arrow (**Passer en titulaire / Make starter**) or **↓** (**Passer en remplaçant**). The header shows "Titulaires n/11". | | Counter turns normal at 11/11, red otherwise. | [ ] |
| H5 | Fill **Min. / Minutes** and event columns: **Buts / Goals**, **Passes décisives / Assists**, **Pénaltys marqués / Penalties scored**, **Buts contre son camp / Own goals**, **Pénaltys manqués / Penalties missed**, **Cartons jaunes / Yellow cards**, **Cartons rouges / Red cards**, **Arrêts / Saves**. Include: a scorer, an assist, a yellow card, a starter substituted at 60', a substitute who came on, a goalkeeper with saves. | | The **Primes** column changes per player. Compare one value with Barèmes (B5): your edited goal prime must show. | [ ] |
| H6 | Add a missing player: **Ajouter un joueur / Add a player** (search), and remove one with `×` (**Retirer de la feuille / Remove from the sheet**). | | | [ ] |
| H7 | (neg) Click **Valider / Validate** with 10 starters in one team. | **Valider** | Error "Il faut 11 titulaires par équipe (domicile : 10/11 …)". | [ ] |
| H8 | (neg) Put a goal count larger than the score, or minutes above 130. | **Valider** | Refused with a player-specific message, or the "Erreur de saisie à vérifier" banner after saving. | [ ] |
| H9 | Click **Enregistrer en tant que brouillon / Save as draft**. | | "Brouillon enregistré." Status "brouillon"; button in Saisie is not green yet. | [ ] |
| H10 | Click **Valider / Validate**. | | "Feuille de match validée." Status "validée". In Saisie the match button turns **Validé / Validated** (green). A sheet with issues shows **Erreur / Error**. | [ ] |
| H11 | Repeat for every match of J1 (one with a **Reporté** match must stay without a sheet). | | | [ ] |
| H12 | **Public match page:** as a gamer open **Ligue 1** → **Résultats / Results**, click the score box. | | Match sheet with starters, substitutes, minutes, events and primes; your own players are highlighted. | [ ] |

---

## PART I — Mercato cycle (admin + gamers)

**Do Part J (settlement of the played matchday) first.** Since 11 Dec 2026 the Mercato is the window *before* the next matchday (docs/MERCATO_CYCLE_PLAN.md): J1 is played and settled, then the Mercato before J2 opens, closes, its orders are executed, and direct transfers open for J2. Closing the Mercato freezes **only the transfer window**, never the site. Statuses: J1 open → closed → settled; J2 draft → **Mercato** → open → closed → settled.

| # | Who | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|---|
| I1 | ADMIN | Open **Mercato**. | menu | Stepper: **Ouverture mercato**, **Fermeture mercato**, **Exécution des ordres & valeurs**, **Transferts directs**. Chips **Avant J2** and **Automatique / Manuel**. Info card: next automatic step and the scheduler's last tick. | [ ] |
| I2 | ADMIN | (neg) Before J1 is settled, try to open the Mercato. | | Refused: the previous matchday must be settled. | [ ] |
| I3 | ADMIN | Click **Ouvrir le mercato / Open the Mercato**, confirm. (In automatic mode it opens by itself at the planned time, default Monday 20:00.) | | Stage "open". Site stays open. | [ ] |
| I4 | GAMER A | Tab **Transfert**: the help text says "Le mercato ferme lundi … à 20:00…". Choose seller and buyer, click **Ajouter un ordre Mercato**. | | Order listed as pending. Composition and captain can still be changed. | [ ] |
| I5 | GAMER A | Cancel it, place it again. | | Slot freed, then used. | [ ] |
| I6 | GAMER A | Place 4 orders, then try a 5th. | | The 5th is refused (4 between two matchdays, orders and direct transfers together). | [ ] |
| I7 | GAMER B | Place 1–2 orders, including the **same bought player** as A. | | | [ ] |
| I8 | ADMIN | Refresh **Mercato**: order table. Cancel one pending order. | **Annuler** | Order cancelled; the manager gets the slot back. | [ ] |
| I9 | ADMIN | **Prolonger / Extend** by 1 hour. | | Closing time moves; direct-transfer time never before it. | [ ] |
| I10 | ADMIN | Click **Fermer le mercato / Close the Mercato** (or wait for the automatic close, default Tuesday 20:00). | | Stage "frozen". **Site stays open** (chip "Site ouvert"); no site banner for gamers. Preview table of values. | [ ] |
| I11 | GAMER A | Try to add or cancel an order. | | Refused: "Le mercato est fermé : les ordres sont en cours d’exécution." The rest of the site works. | [ ] |
| I12 | ADMIN | (test) **Réouvrir le mercato** for N hours, then close again. | | Window reopens until the new closing time. | [ ] |
| I13 | ADMIN | Click **Exécuter les ordres / Execute the orders**. (Automatic mode does it at the close.) | | Orders executed, budgets and values updated. Stage "updated". | [ ] |
| I14 | GAMER A | Check **Mon équipe**: new players, budget, history. | | Matches the preview. | [ ] |
| I15 | ADMIN | (test) **Annuler le mercato**, then execute again. | | Exact rollback, then same result. | [ ] |
| I16 | ADMIN | Click **Ouvrir les transferts directs**. (Automatic mode: at the planned time, default close + 30 min.) | | J2 becomes open; free transfers work, still within the same 4. Teams freeze club by club 2 h before each kickoff. | [ ] |
| I17 | ADMIN | Switch the matchday to **Manuel** in the info card and check that nothing moves by itself at the planned times; switch back. | | | [ ] |
| I18 | ADMIN | After J2's matches have all started: Saisie → **Clôturer et régler**. | | J2 closed (teams snapshotted), settlement review opens. | [ ] |

---

## PART J — ADMIN: settlement (the money)

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| J1 | Once every match of the matchday has started, in **Saisie** select it. The main button reads **Clôturer et régler / Close and settle** (or **Publier (règlement)** if already closed). Click it, confirm. | bottom right | Redirect to "Revue des règlements / Settlement review". | [ ] |
| J2 | Read the page: cards **Calculs prêts / Calculations ready**, **Impact financier / Financial impact**, **Effets joueur / Player effects**, **Montant brut / Gross amount**, **Journal de règlement / Settlement log**, **Historique / History**; columns **Équipe**, **Manager**, **Joueur**, **Capitaine / Captain**, **Bonus**, **Budget**, **Bloqué / Blocked**, **Gain**, **Écart / Gap**. | | Bench players give no money. Totals are consistent. Postponed match players are not paid. | [ ] |
| J3 | Check by hand: one starter's prime × captain ×2, plus **Bonus** +10 % if the bonus came true, plus the prediction gain, split 70 % budget / 30 % blocked. | | Numbers match. | [ ] |
| J4 | Click **Comptabiliser le règlement / Book the settlement**, confirm **Comptabiliser**. | | Status "completed". Budgets and values updated, honours points awarded for the matchday. Cannot be booked twice. | [ ] |
| J5 | In Saisie the matchday shows **Publiée / Published** (grey). | | | [ ] |
| J6 | (neg) Try to edit a match sheet of this matchday. | | Message "Journée déjà réglée : annulez le règlement…". | [ ] |
| J7 | **Correction flow:** click **Annuler et recalculer / Cancel and recalculate**, type **Motif de correction / Correction reason** (8+ characters), click **Annuler le règlement / Cancel the settlement**. | | Money and honours of that matchday are removed. Fix the match sheet, **Valider** again, publish and **Comptabiliser** again. Final numbers equal the corrected data. | [ ] |

---

## PART K — GAMER: check the effects everywhere

| # | Do | Button / place (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| K1 | **Mon équipe**: budget, squad value, blocked account. | sidebar | Updated after settlement. | [ ] |
| K2 | **Pronostics**: open the settled matchday. | tab | Your pick green (correct) or red (wrong), the real result in black. Summary: your score, average of all managers, earnings **Gain**. | [ ] |
| K3 | **Classements / Rankings**. | menu | Six tabs: **Général / Overall**, **Primes**, **Pronostics / Predictions**, **Marché / Speculation**, **Banc de touche / Bench**, **Palmarès / Honours**. | [ ] |
| K4 | For each ranking: change the period (whole season, **Phase aller**, **Phase retour**, **Journée**), search a username, tick "only my friends", sort by clicking a column, use pagination, check the rank arrows. | | Table updates; your name and B are present; arrows show places gained or lost. | [ ] |
| K5 | Sidebar ranking: top 5, `···`, then you with 2 above and 2 below. | | | [ ] |
| K6 | **Ligue 1**: **Résultats / Results** and **Classement / Table**; season drop-down, `‹ J1 ›`, **Voir le classement / See the table**; General / Home / Away. | | Table shows points from the entered scores. | [ ] |
| K7 | Click a club shirt or name. | | Club page: squad table (position, matches, starts, value, owners) and fixtures. **Voir tout l'effectif / See full squad**. | [ ] |
| K8 | **Joueurs / Players**. Switch the views **Général / Overall**, **Performances / Performance**, **Marché / Speculation** (periods **Depuis le début**, **Depuis le dernier mercato**, **Aujourd'hui**). Use **Rechercher un joueur**, **Filtres / Filters**, club multi-select, position (**Gardiens**, **Défenseurs**, **Milieux**, **Attaquants**), price slider, sort, **résultats par page**. | | Goalkeeper filter shows **Arrêts / Saves** and **Clean sheets**. Goals/assists match the sheets. | [ ] |
| K9 | Open a player page (click a name). | | 9-tile stat strip, value chart with a "Mon achat" marker if you own him, list of past matches with primes. | [ ] |
| K10 | **Hall of Fame** (header button). Switch **Managers / Joueurs**, categories (**Record de gains**, **Record du banc**, **Record de mercato**, **Record d'achats**, **Record de ventes**, **Record de perfs**) and **Par journée / Par saison**. | | Podium, top 10, and your own position. | [ ] |
| K11 | Click a manager name anywhere (rankings, friends, Hall of Fame). | | Opens that manager's public profile. | [ ] |

---

## PART L — GAMER: profile and My Space

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| L1 | Avatar → **Mon profil**. Tab **Performances**. | | Rank in each ranking, rank chart, squad value split (primes, Mercato, locked account), last matchday details with a matchday selector, matchday history, season drop-down. | [ ] |
| L2 | Tab **Palmarès / Honours**. | | **POINTS PALMARÈS**, **MEILLEUR CLASSEMENT / BEST RANK**, **TROPHÉES**, trophy grid. Click **Afficher sur ma carte / Show on my card**, later **Retirer de ma carte / Remove from my card**. | [ ] |
| L3 | Check the chosen trophy appears in the sidebar and in the rankings. | | | [ ] |
| L4 | Tab **Historique financier / Financial history** (icon). Use filters **Période / Period**, **Journée / Matchday**, **Opération / Operation** (**Toute la saison**, **Toutes les journées**, **Toutes les opérations**), **Réinitialiser / Reset**. | | List of transfers and earnings with balances. | [ ] |
| L5 | Open **Mon espace / My space** (menu **Paramètres / Settings** icon or avatar). | | Sections **Profil**, **Connexion & sécurité / Login & security**, **Préférences**, **Données personnelles / Personal data**. | [ ] |
| L6 | **Profil:** upload an avatar (**Choisis un fichier ou dépose le ici**), change **Pseudo** (live check shows **Disponible ✓** or **Déjà pris**), **Club de coeur / Favourite club**, **Biographie courte / Short bio**, **Pays / région / Country / region**. Click **Enregistrer / Save**. | | Saved; shown on your profile. | [ ] |
| L7 | **Connexion & sécurité:** **Modifier / Edit** the e-mail, then the password (**Mot de passe**, confirmation, 8+ characters), **Envoyer la confirmation / Send the confirmation**. | | Mail received; (neg) mismatching passwords are refused. | [ ] |
| L8 | **Thème / Theme:** **Mode clair / Light**, **Mode sombre / Dark**, **Mode automatique (système) / Automatic**. | | Colours switch and persist after reload. | [ ] |
| L9 | **Données personnelles:** open **Conditions Générales d'Utilisation / Terms of use**, **Politique de confidentialité / Privacy policy**, **Mentions légales / Legal notice**, **Gérer mes consentements / Manage my consents**. | | Each page opens. | [ ] |
| L10 | **Se déconnecter / Log out** (door icon in the sidebar or My Space). | | Back to the landing page; protected pages ask for login again. | [ ] |
| L11 | **(do this last, with GAMER C):** **Supprimer mon compte / Delete my account**, type the exact username in the confirmation box, click **Supprimer / Delete**. | | Account deactivated and logged out. Cannot log in again. | [ ] |

---

## PART M — ADMIN: managers

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| M1 | Open **Managers**. | menu | Table: **Nom**, **Mail**, **Inscription / Sign-up**, **Dernière connexion / Last login**, **Statut**, **Compte lié / Linked account**. Counters **Inscrits**, **En ligne**, **Nouveaux inscrits cette semaine**. Search **Rechercher un manager**, filter **Inscrit depuis le**, **Statut**. | [ ] |
| M2 | Export: click **Exporter / Export**. | | A CSV downloads. | [ ] |
| M3 | Open GAMER A's manager page. | click row | Cards: **Profil**, **Connexion & sécurité**, **Budget**, **Compte bloqué / Blocked account**, **Compteur capitanat / Captain counter**, **Compteur Bonus / Bonus counter**, **Transferts**, **Comptes liés / Linked accounts**, last-matchday starters and substitutes. Matchday arrows `‹` `›` (**Journée précédente / suivante**). | [ ] |
| M4 | **Corriger / Correct** the budget: **Nouveau montant (€) / New amount** + **Motif / Reason**, click **Corriger**. Same for the blocked account. | | Value changes and an audit entry is written. | [ ] |
| M5 | Reset a captain counter and a bonus counter (`✓` / reset button next to the count), confirm. | | Counter returns to 0/6 or 0/max. | [ ] |
| M6 | In **Transferts** cancel a free transfer (**Annuler**, confirm **Annuler le transfert**). A pending Mercato order: **Annuler**, confirm **Annuler l'ordre**. An executed order says "exécuté" and is undone with the Mercato rollback. | | Team, budget and values return to before. | [ ] |
| M7 | **Connexion & sécurité**: **Renvoyer le mail de vérification / Resend the verification e-mail**, **Réinitialiser le mot de passe / Reset the password**. | | Mails received. | [ ] |
| M8 | **Linked accounts:** log in with GAMER B from the same network, then check **Comptes liés / Linked accounts** on A (shows **Même IP / Same IP**). | | The link appears. Otherwise "Aucun autre compte n'a utilisé la même adresse récemment." | [ ] |
| M9 | GAMER C: click **Bannir / Ban**, enter **Motif / Reason** ("Ex. multi-comptes"), click **Bannir**. | | C cannot log in or play. Status shows **Banni / Banned**. | [ ] |
| M10 | Click **Débannir / Unban**, confirm **Débannir**. | | C can log in again. | [ ] |
| M11 | Click **Réinitialiser le compte / Reset the account**, confirm **Réinitialiser**. | | Squad emptied (must be rebuilt), budget back to the initial budget, prediction earnings kept. | [ ] |
| M12 | Click **Supprimer le compte / Delete the account**, confirm **Supprimer**. | | Account deleted, or anonymised and locked if it has play history. Also test **Supprimer** from the managers list. | [ ] |

---

## PART N — ADMIN: settings, audit, end of season

| # | Do | Button (FR / EN) | Expected | ✔ |
|---|---|---|---|---|
| N1 | Open **Paramètres / Settings**. | menu | Cards: **État du site / Site state**, **Calendrier par défaut du Mercato / Default Mercato schedule**, **Administrateurs / Administrators**, **Historique, corrections et confidentialité / History, corrections and privacy**, **Journal d'audit / Audit log**. | [ ] |
| N2 | **État du site:** enter a reason ("Maintenance"), click **Geler le site / Freeze the site**. | | Gamers cannot transfer. Then **Dégeler le site**, confirm **Dégeler**. | [ ] |
| N3 | **Calendrier par défaut du Mercato:** change day/time of open, close and thaw, click **Enregistrer le calendrier / Save the schedule**. | | New defaults show in Saisie for the next matchday. | [ ] |
| N4 | **Administrateurs:** type a **Pseudo du compte à promouvoir / Username to promote**, click **Ajouter / Add**; log in with it and open `/admin`. Remove with **Retirer / Remove**, confirm **Retirer**. | | The new admin sees the console; after removal they do not. | [ ] |
| N5 | Click **Purger les empreintes de plus de 90 jours / Purge fingerprints older than 90 days**. | | Success message. | [ ] |
| N6 | **Journal d'audit:** check columns **Date**, **Acteur / Actor**, **Action**, **Objet**; page through. | | Every action of this script appears (season, sheet, settlement, ban, budget correction…). | [ ] |
| N7 | Repeat Parts D–J for J2 and later (use J2 to test the **Reporter** payout rule and the 2nd-matchday captain counter). | | Counters accumulate; rankings use two matchdays. | [ ] |
| N8 | **Terminer la saison / End the season** on the season page, confirm **Terminer**. | | Season finished; end-of-season values saved; honours points awarded (Hall of Fame and Palmarès update). The season can no longer be edited. | [ ] |
| N9 | Check **Palmarès** of GAMER A and B and the **Classements → Palmarès** tab. | | Overall and first-half honours points are awarded; best rank updated. | [ ] |

---

## PART Z — Negative and access checks

| # | Do | Expected | ✔ |
|---|---|---|---|
| Z1 | Log in as a normal gamer and open `/admin` and `/admin/baremes`. | Refused or redirected. | [ ] |
| Z2 | Log out and open `/mon-equipe`, `/classements`, `/mon-espace`. | Redirected to login. | [ ] |
| Z3 | Open `/dev-preview`. | 404 in production. | [ ] |
| Z4 | Resize to 393 px (phone): header, bottom bar (**Équipe**, **Classements**, **Ligue 1**, **Joueurs**), bottom sheets, tables scroll. | Everything usable. Admin on phone is lower priority. | [ ] |
| Z5 | Look for English or "Mercado" in the gamer UI. | Only "Mercato" should be visible. | [ ] |
| Z6 | Try browser back/refresh in the middle of a transfer and the sheet form. | No double submission, no lost data. | [ ] |

---

## Known gaps (not testable yet, do not report as bugs)

- **Postponed match payout later** (PRD §13): nothing is paid when the match is played later.
- **Automatic Mercato**: needs CRON_SECRET on Netlify and the scheduled function deployed; until then use the manual buttons.
- **"Free transfers until the squad is validated"**: not built.
- **Duplicate-account screen** (only the per-manager card exists) and the **admin history browser / "Clôture complète"**.
- **CGU checkbox at sign-up** and **"Signaler" (report) on profiles**: not built.
- Tax rates, prime amounts and the prediction formula are provisional until the client confirms them.

## Results sheet

| Part | Steps | Passed | Failed | Notes |
|---|---|---|---|---|
| A–C Admin setup | | | | |
| D Fixtures | | | | |
| E–G Gamer sign-up, team, friends | | | | |
| H Results entry | | | | |
| I Mercato | | | | |
| J Settlement | | | | |
| K–L Gamer checks, profile | | | | |
| M–N Managers, settings, end of season | | | | |
| Z Negative / access | | | | |
