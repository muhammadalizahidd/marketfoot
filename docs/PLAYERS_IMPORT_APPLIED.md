# Player import — APPLIED (2026-12-06 10:59 UTC)

File: `Fichier_Ligue_1_Joueurs_simplifie.xlsx` · season: **QA Season 2026/2027** (active) · plan: [PLAYERS_IMPORT_PLAN.md](PLAYERS_IMPORT_PLAN.md)

Everything below was written to the database in one transaction (backup in `backups/`).

## Summary

| | Count |
|---|---|
| Rows in file | 501 |
| Rows skipped (see problems) | 1 |
| Existing players updated | 40 (value changes 40, club moves 17, position changes 1) |
| New players | 460 |
| Players deactivated (not in file) | 57 |
| Active players after import | 500 |
| Squad replacements | 319 in 28 of 28 squads |
| Captain picks moved (unsettled matchdays) | 1 |
| Replacements that could not be made | 0 |

## Problems in the file

- line 425: duplicate of line 414 (Zaddy Y., AJ Auxerre); first one kept

## Existing players updated

| File name | Matched player | How | Club | Position | Value |
|---|---|---|---|---|---|
| Casimir J. | Josue Casimir | surname + initial | **Le Havre AC → AJ Auxerre** | **MF → FW** | 2.50 M€ → 4.13 M€ |
| van den Boomen B. | Branco van den Boomen | surname + initial | **Toulouse FC → Angers SCO** | MF | 5.00 M€ → 4.65 M€ |
| Balogun F. | Folarin Balogun | surname + initial | AS Monaco | FW | 9.98 M€ → 16.24 M€ |
| Golovin A. | Aleksandr Golovin | surname + initial | AS Monaco | MF | 7.50 M€ → 12.09 M€ |
| Köhn P. | Philipp Kohn | surname + initial | AS Monaco | GK | 5.00 M€ → 7.32 M€ |
| Minamino T. | Takumi Minamino | surname + initial | AS Monaco | MF | 6.50 M€ → 5.89 M€ |
| Zakaria D. | Denis Zakaria | surname + initial | AS Monaco | MF | 8.00 M€ → 11.01 M€ |
| Gallon G. | Gauthier Gallon | surname + initial | **FC Lorient → Le Havre AC** | GK | 2.50 M€ → 3.00 M€ |
| Diallo H. | Habib Diallo | surname + initial | **Strasbourg → Le Mans FC** | FW | 5.48 M€ → 2.35 M€ |
| André B. | Benjamin Andre | surname + initial | Lille OSC | MF | 5.50 M€ → 11.79 M€ |
| Abdul Samed S. | Salis Abdul Samed | surname + initial | **RC Lens → OGC Nice** | MF | 6.00 M€ → 3.21 M€ |
| Diouf Y. | Yehvann Diouf | surname + initial | **ESTAC Troyes → OGC Nice** | GK | 4.00 M€ → 6.86 M€ |
| Wahi E. | Elye Wahi | surname + initial | **RC Lens → OGC Nice** | FW | 9.02 M€ → 7.32 M€ |
| Abdelli H. | Himad Abdelli | surname + initial | **Angers SCO → Olympique de Marseille** | MF | 3.50 M€ → 6.63 M€ |
| Cornelius D. | Derek Cornelius | surname + initial | Olympique de Marseille | DF | 5.00 M€ → 4.75 M€ |
| Gomes A. | Angel Gomes | surname + initial | **Lille OSC → Olympique de Marseille** | MF | 9.00 M€ → 6.52 M€ |
| Gouiri A. | Amine Gouiri | surname + initial | **Stade Rennais FC → Olympique de Marseille** | FW | 7.50 M€ → 13.66 M€ |
| Maupay N. | Neal Maupay | surname + initial | Olympique de Marseille | FW | 6.00 M€ → 4.75 M€ |
| Niakhaté M. | Moussa Niakhate | surname + initial | Olympique Lyonnais | DF | 5.50 M€ → 8.54 M€ |
| Tagliafico N. | Nicolas Tagliafico | surname + initial | Olympique Lyonnais | DF | 5.00 M€ → 5.29 M€ |
| Tolisso C. | Corentin Tolisso | surname + initial | Olympique Lyonnais | MF | 7.50 M€ → 14.58 M€ |
| Chevalier L. | Lucas Chevalier | surname + initial | **Lille OSC → Paris Saint-Germain** | GK | 8.00 M€ → 10.16 M€ |
| Dembélé O. | Ousmane Dembele | surname + initial | Paris Saint-Germain | FW | 22.00 M€ → 18.86 M€ |
| Hakimi A. | Achraf Hakimi | surname + initial | Paris Saint-Germain | DF | 18.00 M€ → 9.78 M€ |
| Marquinhos M. | Marquinhos Marquinhos | surname + initial | Paris Saint-Germain | DF | 15.00 M€ → 7.68 M€ |
| Mendes N. | Nuno Mendes | surname + initial | Paris Saint-Germain | DF | 17.00 M€ → 12.32 M€ |
| Ruiz F. | Fabian Ruiz | surname + initial | Paris Saint-Germain | MF | 14.00 M€ → 10.92 M€ |
| Vitinha V. | Vitinha Ferreira | single name (first name) + position | Paris Saint-Germain | MF | 16.00 M€ → 17.18 M€ |
| Zaïre-Emery W. | Warren Zaire-Emery | surname + initial | Paris Saint-Germain | MF | 19.00 M€ → 14.55 M€ |
| Gradit J. | Jonathan Gradit | surname + initial | RC Lens | DF | 4.50 M€ → 5.25 M€ |
| Sotoca F. | Florian Sotoca | surname + initial | RC Lens | FW | 5.02 M€ → 5.37 M€ |
| Todibo JC. | Jean-Clair Todibo | surname + initial | **OGC Nice → RC Lens** | DF | 9.00 M€ → 9.36 M€ |
| Ajorque L. | Ludovic Ajorque | surname + initial | Stade Brestois 29 | FW | 5.00 M€ → 8.92 M€ |
| Chardonnet B. | Brendan Chardonnet | surname + initial | Stade Brestois 29 | DF | 3.50 M€ → 4.70 M€ |
| Lloris G. | Gautier Lloris | surname + initial | **Le Havre AC → Stade Brestois 29** | DF | 2.50 M€ → 4.65 M€ |
| Magnetti H. | Hugo Magnetti | surname + initial | Stade Brestois 29 | MF | 4.50 M€ → 6.15 M€ |
| Camara M. | Mahdi Camara | surname + initial | **Stade Brestois 29 → Stade Rennais FC** | MF | 4.00 M€ → 9.01 M€ |
| Merlin Q. | Quentin Merlin | surname + initial | **Le Mans FC → Stade Rennais FC** | DF | 4.00 M€ → 6.36 M€ |
| Samba B. | Brice Samba | surname + initial | **RC Lens → Stade Rennais FC** | GK | 7.00 M€ → 10.79 M€ |
| Mara S. | Sekou Mara | surname + initial | **FC Lorient → Strasbourg** | FW | 3.52 M€ → 4.67 M€ |

## Players deactivated (not in the file)

- Mathieu Cafaro (MF, AJ Auxerre, 3.00 M€) — in 9 squad(s)
- Gautier Larsonneur (GK, AJ Auxerre, 2.50 M€) — in 8 squad(s)
- Leo Petrot (DF, AJ Auxerre, 2.50 M€) — in 9 squad(s)
- Ibrahim Sissoko (FW, AJ Auxerre, 3.50 M€) — in 8 squad(s)
- Paul Bernardoni (GK, Angers SCO, 3.00 M€) — in 10 squad(s)
- Mathias Pereira Lage (FW, Angers SCO, 3.00 M€) — in 9 squad(s)
- Eliesse Ben Seghir (FW, AS Monaco, 8.98 M€) — in 8 squad(s)
- George Ilenikhena (FW, AS Monaco, 8.00 M€) — in 1 squad(s)
- Wilfried Singo (DF, AS Monaco, 7.00 M€) — in 8 squad(s)
- Emmanuel Agbadou (DF, ESTAC Troyes, 5.00 M€) — in 14 squad(s)
- Junya Ito (FW, ESTAC Troyes, 5.50 M€) — in 5 squad(s)
- Emmanuel Little (MF, ESTAC Troyes, 4.50 M€) — in 11 squad(s)
- Enock Kwateng (DF, FC Lorient, 2.50 M€) — in 11 squad(s)
- Arthur Desmas (GK, Le Havre AC, 3.00 M€) — in 3 squad(s)
- Daler Kuzyaev (FW, Le Havre AC, 3.00 M€) — in 6 squad(s)
- Pedro Chirivella (MF, Le Mans FC, 4.50 M€) — in 7 squad(s)
- Alban Lafont (GK, Le Mans FC, 5.00 M€) — in 4 squad(s)
- Mostafa Mohamed (FW, Le Mans FC, 5.50 M€) — in 6 squad(s)
- Alexsandro Alexsandro (DF, Lille OSC, 5.00 M€) — in 10 squad(s)
- Mohamed Bayo (FW, Lille OSC, 6.00 M€) — in 7 squad(s)
- Jonathan David (FW, Lille OSC, 18.00 M€) — in 0 squad(s)
- Bafode Diakite (DF, Lille OSC, 6.50 M€) — in 6 squad(s)
- Edon Zhegrova (FW, Lille OSC, 8.00 M€) — in 3 squad(s)
- Marcin Bulka (GK, OGC Nice, 6.00 M€) — in 3 squad(s)
- Evann Guessand (FW, OGC Nice, 5.50 M€) — in 3 squad(s)
- Terem Moffi (FW, OGC Nice, 7.00 M€) — in 2 squad(s)
- Khephren Thuram (MF, OGC Nice, 10.00 M€) — in 2 squad(s)
- Lilian Brassier (DF, Olympique de Marseille, 5.00 M€) — in 12 squad(s)
- Valentin Carboni (MF, Olympique de Marseille, 9.00 M€) — in 2 squad(s)
- Mason Greenwood (FW, Olympique de Marseille, 13.00 M€) — in 2 squad(s)
- Luis Henrique (FW, Olympique de Marseille, 7.00 M€) — in 3 squad(s)
- Pierre-Emile Hojbjerg (MF, Olympique de Marseille, 8.00 M€) — in 2 squad(s)
- Geronimo Rulli (GK, Olympique de Marseille, 5.50 M€) — in 6 squad(s)
- Maxence Caqueret (MF, Olympique Lyonnais, 7.00 M€) — in 0 squad(s)
- Rayan Cherki (FW, Olympique Lyonnais, 12.02 M€) — in 6 squad(s)
- Alexandre Lacazette (FW, Olympique Lyonnais, 8.00 M€) — in 1 squad(s)
- Gift Orban (FW, Olympique Lyonnais, 7.00 M€) — in 4 squad(s)
- Lucas Perri (GK, Olympique Lyonnais, 6.00 M€) — in 1 squad(s)
- Benjamin Lecomte (GK, Paris FC, 4.00 M€) — in 3 squad(s)
- Teji Savanier (MF, Paris FC, 5.00 M€) — in 5 squad(s)
- Kevin Vanzeir (FW, Paris FC, 3.50 M€) — in 8 squad(s)
- Bradley Barcola (FW, Paris Saint-Germain, 20.00 M€) — in 1 squad(s)
- Gianluigi Donnarumma (GK, Paris Saint-Germain, 9.00 M€) — in 1 squad(s)
- Goncalo Ramos (FW, Paris Saint-Germain, 18.00 M€) — in 0 squad(s)
- Kevin Danso (DF, RC Lens, 8.00 M€) — in 5 squad(s)
- Marco Bizot (GK, Stade Brestois 29, 4.00 M€) — in 8 squad(s)
- Romain Del Castillo (MF, Stade Brestois 29, 5.00 M€) — in 2 squad(s)
- Dogan Alemdar (GK, Stade Rennais FC, 4.00 M€) — in 6 squad(s)
- Benjamin Bourigeaud (MF, Stade Rennais FC, 5.50 M€) — in 6 squad(s)
- Arnaud Kalimuendo (FW, Stade Rennais FC, 6.00 M€) — in 4 squad(s)
- Arthur Theate (DF, Stade Rennais FC, 7.00 M€) — in 5 squad(s)
- Lucas Perrin (DF, Strasbourg, 4.00 M€) — in 9 squad(s)
- Matz Sels (GK, Strasbourg, 3.50 M€) — in 5 squad(s)
- Ibrahima Sissoko (MF, Strasbourg, 4.52 M€) — in 9 squad(s)
- Thijs Dallinga (FW, Toulouse FC, 6.00 M€) — in 6 squad(s)
- Mikkel Desler (DF, Toulouse FC, 3.50 M€) — in 13 squad(s)
- Maxime Dupe (GK, Toulouse FC, 3.50 M€) — in 5 squad(s)

## Squad replacements

| Gamer | Out | In | Why | Value out → in |
|---|---|---|---|---|
| alisquad | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| alisquad | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| alisquad | Alexsandro Alexsandro (DF, Lille OSC) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| alisquad | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| alisquad | Kevin Danso (DF, RC Lens) | L. Digne (DF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.03 M€ |
| alisquad | Dogan Alemdar (GK, Stade Rennais FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| alisquad | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| alisquad | Marco Bizot (GK, Stade Brestois 29) | K. Belazzoug (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.08 M€ |
| alisquad | Emmanuel Agbadou (DF, ESTAC Troyes) | A. Ait Boudlal (DF, Stade Rennais FC) | not in file | 5.00 M€ → 5.07 M€ |
| alisquad | Thijs Dallinga (FW, Toulouse FC) | M. Detourbet (FW, AS Monaco) | not in file | 6.00 M€ → 6.10 M€ |
| alisquad | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| alisquad | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| alisquad | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| Banc2Touche | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Banc2Touche | Valentin Carboni (MF, Olympique de Marseille) | Mahdi Camara (MF, Stade Rennais FC) | not in file | 9.00 M€ → 9.01 M€ |
| Banc2Touche | Bafode Diakite (DF, Lille OSC) | I. Doukouré (DF, Strasbourg) | not in file | 6.50 M€ → 6.75 M€ |
| Banc2Touche | Romain Del Castillo (MF, Stade Brestois 29) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| Banc2Touche | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| Banc2Touche | Junya Ito (FW, ESTAC Troyes) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Banc2Touche | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| Banc2Touche | Alban Lafont (GK, Le Mans FC) | A. Bodart (GK, Lille OSC) | not in file | 5.00 M€ → 4.80 M€ |
| Banc2Touche | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Banc2Touche | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| Banc2Touche | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| Banc2Touche | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| CaviarEnStock | George Ilenikhena (FW, AS Monaco) | I. Soumaré (FW, Stade Rennais FC) | not in file | 8.00 M€ → 8.07 M€ |
| CaviarEnStock | Bafode Diakite (DF, Lille OSC) | Quentin Merlin (DF, Stade Rennais FC) | not in file | 6.50 M€ → 6.36 M€ |
| CaviarEnStock | Benjamin Lecomte (GK, Paris FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| CaviarEnStock | Ibrahim Sissoko (FW, AJ Auxerre) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| CaviarEnStock | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| CaviarEnStock | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| CaviarEnStock | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| CaviarEnStock | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| CaviarEnStock | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| CaviarEnStock | Marco Bizot (GK, Stade Brestois 29) | E. Selvik (GK, Stade Brestois 29) | not in file | 4.00 M€ → 4.22 M€ |
| CaviarEnStock | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| ClubDesCinq | Valentin Carboni (MF, Olympique de Marseille) | Mahdi Camara (MF, Stade Rennais FC) | not in file | 9.00 M€ → 9.01 M€ |
| ClubDesCinq | Gift Orban (FW, Olympique Lyonnais) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| ClubDesCinq | Alban Lafont (GK, Le Mans FC) | A. Bodart (GK, Lille OSC) | not in file | 5.00 M€ → 4.80 M€ |
| ClubDesCinq | Teji Savanier (MF, Paris FC) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| ClubDesCinq | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| ClubDesCinq | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| ClubDesCinq | Alexsandro Alexsandro (DF, Lille OSC) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| ClubDesCinq | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| ClubDesCinq | Thijs Dallinga (FW, Toulouse FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| ClubDesCinq | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| ClubDesCinq | Marco Bizot (GK, Stade Brestois 29) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| CornerKing | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| CornerKing | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| CornerKing | Arthur Theate (DF, Stade Rennais FC) | R. Aguilar (DF, RC Lens) | not in file | 7.00 M€ → 6.84 M€ |
| CornerKing | Matz Sels (GK, Strasbourg) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| CornerKing | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| CornerKing | Mostafa Mohamed (FW, Le Mans FC) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| CornerKing | Pedro Chirivella (MF, Le Mans FC) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| CornerKing | Teji Savanier (MF, Paris FC) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| CornerKing | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| CornerKing | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| CornerKing | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| CornerKing | Marco Bizot (GK, Stade Brestois 29) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| FergieTime90 | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| FergieTime90 | Arnaud Kalimuendo (FW, Stade Rennais FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| FergieTime90 | Maxime Dupe (GK, Toulouse FC) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| FergieTime90 | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| FergieTime90 | Pedro Chirivella (MF, Le Mans FC) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| FergieTime90 | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| FergieTime90 | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| FergieTime90 | Mohamed Bayo (FW, Lille OSC) | M. Detourbet (FW, AS Monaco) | not in file | 6.00 M€ → 6.10 M€ |
| FergieTime90 | Dogan Alemdar (GK, Stade Rennais FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| FergieTime90 | Emmanuel Agbadou (DF, ESTAC Troyes) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| FergieTime90 | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| Flo-Cash93 | Luis Henrique (FW, Olympique de Marseille) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Flo-Cash93 | Bafode Diakite (DF, Lille OSC) | Quentin Merlin (DF, Stade Rennais FC) | not in file | 6.50 M€ → 6.36 M€ |
| Flo-Cash93 | Arnaud Kalimuendo (FW, Stade Rennais FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| Flo-Cash93 | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| Flo-Cash93 | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Flo-Cash93 | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| Flo-Cash93 | Alban Lafont (GK, Le Mans FC) | A. Bodart (GK, Lille OSC) | not in file | 5.00 M€ → 4.80 M€ |
| Flo-Cash93 | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Flo-Cash93 | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| Flo-Cash93 | Thijs Dallinga (FW, Toulouse FC) | M. Detourbet (FW, AS Monaco) | not in file | 6.00 M€ → 6.10 M€ |
| Flo-Cash93 | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Francas67 | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Francas67 | Arthur Theate (DF, Stade Rennais FC) | R. Aguilar (DF, RC Lens) | not in file | 7.00 M€ → 6.84 M€ |
| Francas67 | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| Francas67 | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Francas67 | Maxime Dupe (GK, Toulouse FC) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Francas67 | Teji Savanier (MF, Paris FC) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| Francas67 | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Francas67 | Alexsandro Alexsandro (DF, Lille OSC) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| Francas67 | Dogan Alemdar (GK, Stade Rennais FC) | E. Selvik (GK, Stade Brestois 29) | not in file | 4.00 M€ → 4.22 M€ |
| Jilou89 | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Jilou89 | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| Jilou89 | Junya Ito (FW, ESTAC Troyes) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Jilou89 | Alban Lafont (GK, Le Mans FC) | A. Bodart (GK, Lille OSC) | not in file | 5.00 M€ → 4.80 M€ |
| Jilou89 | Pedro Chirivella (MF, Le Mans FC) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Jilou89 | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| Jilou89 | Ibrahim Sissoko (FW, AJ Auxerre) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Jilou89 | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Jilou89 | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Jilou89 | Alexsandro Alexsandro (DF, Lille OSC) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Kiffeur1893 | Bafode Diakite (DF, Lille OSC) | Quentin Merlin (DF, Stade Rennais FC) | not in file | 6.50 M€ → 6.36 M€ |
| Kiffeur1893 | Marcin Bulka (GK, OGC Nice) | A. Lopes (GK, Angers SCO) | not in file | 6.00 M€ → 6.00 M€ |
| Kiffeur1893 | Matz Sels (GK, Strasbourg) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Kiffeur1893 | Mostafa Mohamed (FW, Le Mans FC) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Kiffeur1893 | Teji Savanier (MF, Paris FC) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| Kiffeur1893 | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Kiffeur1893 | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Kiffeur1893 | Kevin Danso (DF, RC Lens) | L. Digne (DF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.03 M€ |
| Kiffeur1893 | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| Kiffeur1893 | Thijs Dallinga (FW, Toulouse FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| LeCholismo | Gianluigi Donnarumma (GK, Paris Saint-Germain) | G. Restes (GK, Toulouse FC) | not in file | 9.00 M€ → 8.83 M€ |
| LeCholismo | Arthur Theate (DF, Stade Rennais FC) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| LeCholismo | Arnaud Kalimuendo (FW, Stade Rennais FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| LeCholismo | Evann Guessand (FW, OGC Nice) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| LeCholismo | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| LeCholismo | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| LeCholismo | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| LeCholismo | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| LeCholismo | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Ligue1Addict | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Ligue1Addict | Alexandre Lacazette (FW, Olympique Lyonnais) | I. Soumaré (FW, Stade Rennais FC) | not in file | 8.00 M€ → 8.07 M€ |
| Ligue1Addict | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| Ligue1Addict | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| Ligue1Addict | Maxime Dupe (GK, Toulouse FC) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Ligue1Addict | Mostafa Mohamed (FW, Le Mans FC) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Ligue1Addict | Pedro Chirivella (MF, Le Mans FC) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Ligue1Addict | Teji Savanier (MF, Paris FC) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| Ligue1Addict | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| Ligue1Addict | Ibrahim Sissoko (FW, AJ Auxerre) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Ligue1Addict | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Ligue1Addict | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Ligue1Addict | Kevin Danso (DF, RC Lens) | L. Digne (DF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.03 M€ |
| MbappéFan7 | Mason Greenwood (FW, Olympique de Marseille) | Amine Gouiri (FW, Olympique de Marseille) | not in file | 13.00 M€ → 13.66 M€ |
| MbappéFan7 | Lucas Perri (GK, Olympique Lyonnais) | A. Lopes (GK, Angers SCO) | not in file | 6.00 M€ → 6.00 M€ |
| MbappéFan7 | Edon Zhegrova (FW, Lille OSC) | I. Soumaré (FW, Stade Rennais FC) | not in file | 8.00 M€ → 8.07 M€ |
| MbappéFan7 | Marcin Bulka (GK, OGC Nice) | O. Gill (GK, Lille OSC) | not in file | 6.00 M€ → 5.29 M€ |
| MbappéFan7 | Terem Moffi (FW, OGC Nice) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| MbappéFan7 | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| MbappéFan7 | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| MbappéFan7 | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| MbappéFan7 | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| MbappéFan7 | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| MbappéFan7 | Alexsandro Alexsandro (DF, Lille OSC) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| MbappéFan7 | Kevin Danso (DF, RC Lens) | L. Digne (DF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.03 M€ |
| MbappéFan7 | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| MbappéFan7 | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Mercato_Max | Gift Orban (FW, Olympique Lyonnais) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Mercato_Max | Khephren Thuram (MF, OGC Nice) | P. Šulc (MF, Olympique Lyonnais) | not in file | 10.00 M€ → 10.58 M€ |
| Mercato_Max | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| Mercato_Max | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| Mercato_Max | Junya Ito (FW, ESTAC Troyes) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Mercato_Max | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Mercato_Max | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Mercato_Max | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| Mercato_Max | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| Mercato_Max | Alexsandro Alexsandro (DF, Lille OSC) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Mercato_Max | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| Mercato_Max | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| Mercato_Max | Marco Bizot (GK, Stade Brestois 29) | E. Selvik (GK, Stade Brestois 29) | not in file | 4.00 M€ → 4.22 M€ |
| mysquad | Bradley Barcola (FW, Paris Saint-Germain) | Ousmane Dembele (FW, Paris Saint-Germain) | not in file | 20.00 M€ → 18.86 M€ |
| mysquad | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| mysquad | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| mysquad | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| mysquad | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| mysquad | Matz Sels (GK, Strasbourg) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| mysquad | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| mysquad | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| mysquad | Ibrahim Sissoko (FW, AJ Auxerre) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| mysquad | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Oscarrrito | Evann Guessand (FW, OGC Nice) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Oscarrrito | Terem Moffi (FW, OGC Nice) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Oscarrrito | Khephren Thuram (MF, OGC Nice) | P. Šulc (MF, Olympique Lyonnais) | not in file | 10.00 M€ → 10.58 M€ |
| Oscarrrito | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| Oscarrrito | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| Oscarrrito | Junya Ito (FW, ESTAC Troyes) | A. Sima (FW, RC Lens) | not in file | 5.50 M€ → 5.53 M€ |
| Oscarrrito | Mostafa Mohamed (FW, Le Mans FC) | J. Ortega (FW, Strasbourg) | not in file | 5.50 M€ → 5.54 M€ |
| Oscarrrito | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| Oscarrrito | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Oscarrrito | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Oscarrrito | Alexsandro Alexsandro (DF, Lille OSC) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| Oscarrrito | Emmanuel Agbadou (DF, ESTAC Troyes) | A. Ait Boudlal (DF, Stade Rennais FC) | not in file | 5.00 M€ → 5.07 M€ |
| Oscarrrito | Paul Bernardoni (GK, Angers SCO) | Gauthier Gallon (GK, Le Havre AC) | not in file | 3.00 M€ → 3.00 M€ |
| OusmaneBO | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| OusmaneBO | Evann Guessand (FW, OGC Nice) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| OusmaneBO | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| OusmaneBO | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| OusmaneBO | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| OusmaneBO | Pedro Chirivella (MF, Le Mans FC) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| OusmaneBO | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| OusmaneBO | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| OusmaneBO | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| OusmaneBO | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| OusmaneBO | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| OusmaneBO | Kevin Danso (DF, RC Lens) | L. Digne (DF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.03 M€ |
| Palluuul | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| Palluuul | Luis Henrique (FW, Olympique de Marseille) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Palluuul | Gift Orban (FW, Olympique Lyonnais) | Elye Wahi (FW, OGC Nice) | not in file | 7.00 M€ → 7.32 M€ |
| Palluuul | Arnaud Kalimuendo (FW, Stade Rennais FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| Palluuul | Romain Del Castillo (MF, Stade Brestois 29) | N. Nartey (MF, Olympique Lyonnais) | not in file | 5.00 M€ → 4.88 M€ |
| Palluuul | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| Palluuul | Maxime Dupe (GK, Toulouse FC) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Palluuul | Benjamin Lecomte (GK, Paris FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| Palluuul | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Palluuul | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Palluuul | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| Palluuul | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| Palluuul | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| Passedédela | Geronimo Rulli (GK, Olympique de Marseille) | O. Gill (GK, Lille OSC) | not in file | 5.50 M€ → 5.29 M€ |
| Passedédela | Arthur Theate (DF, Stade Rennais FC) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Passedédela | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| Passedédela | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Passedédela | Pedro Chirivella (MF, Le Mans FC) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.50 M€ → 4.53 M€ |
| Passedédela | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Passedédela | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Passedédela | Thijs Dallinga (FW, Toulouse FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| Petarmouillé | Gift Orban (FW, Olympique Lyonnais) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Petarmouillé | Bafode Diakite (DF, Lille OSC) | I. Doukouré (DF, Strasbourg) | not in file | 6.50 M€ → 6.75 M€ |
| Petarmouillé | Arthur Theate (DF, Stade Rennais FC) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Petarmouillé | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| Petarmouillé | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| Petarmouillé | Ibrahim Sissoko (FW, AJ Auxerre) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Petarmouillé | Mathias Pereira Lage (FW, Angers SCO) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Petarmouillé | Emmanuel Agbadou (DF, ESTAC Troyes) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Petarmouillé | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Petarmouillé | Marco Bizot (GK, Stade Brestois 29) | E. Selvik (GK, Stade Brestois 29) | not in file | 4.00 M€ → 4.22 M€ |
| QA_Claude | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| QA_Claude | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| QA_Claude | Arthur Desmas (GK, Le Havre AC) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| QA_Claude | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| QA_Claude | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| QA_Claude | Gautier Larsonneur (GK, AJ Auxerre) | H. Konaté (GK, ESTAC Troyes) | not in file | 2.50 M€ → 3.00 M€ |
| QA_Claude | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| QA_Claude | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| QA_Claude | Ibrahim Sissoko (FW, AJ Auxerre) | I. Azizi (FW, Toulouse FC) | not in file | 3.50 M€ → 3.51 M€ |
| QA_Claude | Mathias Pereira Lage (FW, Angers SCO) | P. Peter (FW, Angers SCO) | not in file | 3.00 M€ → 3.15 M€ |
| QA_Claude | Enock Kwateng (DF, FC Lorient) | G. Gomis (DF, Le Havre AC) | not in file | 2.50 M€ → 2.54 M€ |
| QA_Claude | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| SortiDuFrigo | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| SortiDuFrigo | Mason Greenwood (FW, Olympique de Marseille) | Amine Gouiri (FW, Olympique de Marseille) | not in file | 13.00 M€ → 13.66 M€ |
| SortiDuFrigo | Edon Zhegrova (FW, Lille OSC) | I. Soumaré (FW, Stade Rennais FC) | not in file | 8.00 M€ → 8.07 M€ |
| SortiDuFrigo | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| SortiDuFrigo | Emmanuel Little (MF, ESTAC Troyes) | M. Lopez (MF, Paris FC) | not in file | 4.50 M€ → 4.53 M€ |
| SortiDuFrigo | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| SortiDuFrigo | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| SortiDuFrigo | Ibrahim Sissoko (FW, AJ Auxerre) | I. Azizi (FW, Toulouse FC) | not in file | 3.50 M€ → 3.51 M€ |
| SortiDuFrigo | Alexsandro Alexsandro (DF, Lille OSC) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| SortiDuFrigo | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| SortiDuFrigo | Arthur Desmas (GK, Le Havre AC) | Gauthier Gallon (GK, Le Havre AC) | not in file | 3.00 M€ → 3.00 M€ |
| SortiDuFrigo | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| TacleGlissé | Pierre-Emile Hojbjerg (MF, Olympique de Marseille) | L. Beraldo (MF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.14 M€ |
| TacleGlissé | Lucas Perrin (DF, Strasbourg) | M. Mbow (DF, Paris FC) | not in file | 4.00 M€ → 4.00 M€ |
| TacleGlissé | Junya Ito (FW, ESTAC Troyes) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| TacleGlissé | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| TacleGlissé | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| TacleGlissé | Mostafa Mohamed (FW, Le Mans FC) | A. Sima (FW, RC Lens) | not in file | 5.50 M€ → 5.53 M€ |
| TacleGlissé | Benjamin Lecomte (GK, Paris FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| TacleGlissé | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| TacleGlissé | Enock Kwateng (DF, FC Lorient) | G. Gomis (DF, Le Havre AC) | not in file | 2.50 M€ → 2.54 M€ |
| TacleGlissé | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| TacleGlissé | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| TacleGlissé | Dogan Alemdar (GK, Stade Rennais FC) | K. Belazzoug (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.08 M€ |
| TacleGlissé | Emmanuel Agbadou (DF, ESTAC Troyes) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| TacleGlissé | Arthur Desmas (GK, Le Havre AC) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Trutlejkshuu | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Trutlejkshuu | Pierre-Emile Hojbjerg (MF, Olympique de Marseille) | L. Beraldo (MF, Paris Saint-Germain) | not in file | 8.00 M€ → 8.14 M€ |
| Trutlejkshuu | Matz Sels (GK, Strasbourg) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Trutlejkshuu | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Trutlejkshuu | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| Trutlejkshuu | Mostafa Mohamed (FW, Le Mans FC) | M. Biereth (FW, AS Monaco) | not in file | 5.50 M€ → 5.47 M€ |
| Trutlejkshuu | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Trutlejkshuu | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| Trutlejkshuu | Ibrahim Sissoko (FW, AJ Auxerre) | I. Azizi (FW, Toulouse FC) | not in file | 3.50 M€ → 3.51 M€ |
| Trutlejkshuu | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| Trutlejkshuu | Emmanuel Agbadou (DF, ESTAC Troyes) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| TurpinLeJuge | Edon Zhegrova (FW, Lille OSC) | I. Soumaré (FW, Stade Rennais FC) | not in file | 8.00 M€ → 8.07 M€ |
| TurpinLeJuge | Matz Sels (GK, Strasbourg) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| TurpinLeJuge | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| TurpinLeJuge | Pedro Chirivella (MF, Le Mans FC) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.50 M€ → 4.53 M€ |
| TurpinLeJuge | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| TurpinLeJuge | Leo Petrot (DF, AJ Auxerre) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| TurpinLeJuge | Enock Kwateng (DF, FC Lorient) | G. Gomis (DF, Le Havre AC) | not in file | 2.50 M€ → 2.54 M€ |
| TurpinLeJuge | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| TurpinLeJuge | Thijs Dallinga (FW, Toulouse FC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| TurpinLeJuge | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| ultimatefootball | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| ultimatefootball | Alexsandro Alexsandro (DF, Lille OSC) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| ultimatefootball | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| ultimatefootball | Dogan Alemdar (GK, Stade Rennais FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| ultimatefootball | Ibrahima Sissoko (MF, Strasbourg) | R. Ndiaye (MF, Le Havre AC) | not in file | 4.52 M€ → 4.53 M€ |
| ultimatefootball | Emmanuel Agbadou (DF, ESTAC Troyes) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| ultimatefootball | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| ultimatefootball | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| ultimatefootball | Gautier Larsonneur (GK, AJ Auxerre) | E. Hatfout (GK, Le Mans FC) | not in file | 2.50 M€ → 3.00 M€ |
| ultimatefootball | Enock Kwateng (DF, FC Lorient) | L. Calodat (DF, Le Mans FC) | not in file | 2.50 M€ → 2.50 M€ |
| ultimatefootball | Josue Casimir (FW, AJ Auxerre) | D. Mosengo (MF, Le Havre AC) | position changed (MF → FW) | 2.50 M€ → 2.54 M€ |
| user_player | Eliesse Ben Seghir (FW, AS Monaco) | L. Sinayoko (FW, Paris FC) | not in file | 8.98 M€ → 8.94 M€ |
| user_player | Lilian Brassier (DF, Olympique de Marseille) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| user_player | Rayan Cherki (FW, Olympique Lyonnais) | A. Ueda (FW, Lille OSC) | not in file | 12.02 M€ → 11.99 M€ |
| user_player | Alexsandro Alexsandro (DF, Lille OSC) | I. Cossier (DF, Lille OSC) | not in file | 5.00 M€ → 4.95 M€ |
| user_player | Mohamed Bayo (FW, Lille OSC) | P. Brunner (FW, AS Monaco) | not in file | 6.00 M€ → 5.93 M€ |
| user_player | Dogan Alemdar (GK, Stade Rennais FC) | N. Lemaitre (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.06 M€ |
| user_player | Benjamin Bourigeaud (MF, Stade Rennais FC) | O. Kellyman (MF, Strasbourg) | not in file | 5.50 M€ → 5.47 M€ |
| user_player | Marco Bizot (GK, Stade Brestois 29) | K. Belazzoug (GK, Stade Rennais FC) | not in file | 4.00 M€ → 4.08 M€ |
| user_player | Emmanuel Agbadou (DF, ESTAC Troyes) | A. Ait Boudlal (DF, Stade Rennais FC) | not in file | 5.00 M€ → 5.07 M€ |
| user_player | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| user_player | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| user_player | Paul Bernardoni (GK, Angers SCO) | E. Hatfout (GK, Le Mans FC) | not in file | 3.00 M€ → 3.00 M€ |
| Zizou-mercato | Wilfried Singo (DF, AS Monaco) | C. Cresswell (DF, Stade Rennais FC) | not in file | 7.00 M€ → 7.04 M€ |
| Zizou-mercato | Luis Henrique (FW, Olympique de Marseille) | D. Bakwa (FW, Lille OSC) | not in file | 7.00 M€ → 6.88 M€ |
| Zizou-mercato | Bafode Diakite (DF, Lille OSC) | I. Doukouré (DF, Strasbourg) | not in file | 6.50 M€ → 6.75 M€ |
| Zizou-mercato | Marcin Bulka (GK, OGC Nice) | A. Lopes (GK, Angers SCO) | not in file | 6.00 M€ → 6.00 M€ |
| Zizou-mercato | Emmanuel Little (MF, ESTAC Troyes) | D. Cissé (MF, Stade Rennais FC) | not in file | 4.50 M€ → 4.48 M€ |
| Zizou-mercato | Maxime Dupe (GK, Toulouse FC) | M. Niflore (GK, Toulouse FC) | not in file | 3.50 M€ → 3.58 M€ |
| Zizou-mercato | Mikkel Desler (DF, Toulouse FC) | S. Diomandé (DF, AJ Auxerre) | not in file | 3.50 M€ → 3.50 M€ |
| Zizou-mercato | Kevin Vanzeir (FW, Paris FC) | J. Vignolo (FW, Toulouse FC) | not in file | 3.50 M€ → 3.50 M€ |
| Zizou-mercato | Daler Kuzyaev (FW, Le Havre AC) | A. Zossou (FW, AJ Auxerre) | not in file | 3.00 M€ → 2.98 M€ |
| Zizou-mercato | Emmanuel Agbadou (DF, ESTAC Troyes) | P. Frankowski (DF, Stade Rennais FC) | not in file | 5.00 M€ → 4.97 M€ |
| Zizou-mercato | Mathieu Cafaro (MF, AJ Auxerre) | A. Piedfort (MF, AJ Auxerre) | not in file | 3.00 M€ → 2.99 M€ |
| Zizou-mercato | Marco Bizot (GK, Stade Brestois 29) | E. Selvik (GK, Stade Brestois 29) | not in file | 4.00 M€ → 4.22 M€ |

## Captain picks moved

- user_player, J4: Benjamin Bourigeaud (MF, Stade Rennais FC) → O. Kellyman (MF, Strasbourg)

## Squad values before → after

| Gamer | Before | After | Replacements |
|---|---|---|---|
| alisquad | 104.00 M€ | 115.58 M€ | 13 |
| Banc2Touche | 102.00 M€ | 118.02 M€ | 12 |
| CaviarEnStock | 95.52 M€ | 108.86 M€ | 11 |
| ClubDesCinq | 102.52 M€ | 121.96 M€ | 11 |
| CornerKing | 103.50 M€ | 125.11 M€ | 12 |
| FergieTime90 | 98.00 M€ | 114.18 M€ | 11 |
| Flo-Cash93 | 103.02 M€ | 121.20 M€ | 11 |
| Francas67 | 105.04 M€ | 123.69 M€ | 9 |
| Jilou89 | 102.50 M€ | 120.58 M€ | 10 |
| Kiffeur1893 | 102.54 M€ | 121.06 M€ | 10 |
| LeCholismo | 102.54 M€ | 123.59 M€ | 9 |
| Ligue1Addict | 100.00 M€ | 102.10 M€ | 13 |
| MbappéFan7 | 100.04 M€ | 116.15 M€ | 14 |
| Mercato_Max | 102.00 M€ | 115.06 M€ | 13 |
| mysquad | 102.48 M€ | 127.13 M€ | 10 |
| Oscarrrito | 100.52 M€ | 115.44 M€ | 13 |
| OusmaneBO | 101.50 M€ | 112.23 M€ | 12 |
| Palluuul | 104.54 M€ | 109.73 M€ | 13 |
| Passedédela | 101.02 M€ | 107.97 M€ | 8 |
| Petarmouillé | 99.54 M€ | 109.85 M€ | 10 |
| QA_Claude | 60.52 M€ | 76.01 M€ | 12 |
| SortiDuFrigo | 102.00 M€ | 121.06 M€ | 12 |
| TacleGlissé | 104.98 M€ | 105.19 M€ | 14 |
| Trutlejkshuu | 100.46 M€ | 127.18 M€ | 11 |
| TurpinLeJuge | 94.00 M€ | 106.11 M€ | 10 |
| ultimatefootball | 101.56 M€ | 109.06 M€ | 11 |
| user_player | 103.48 M€ | 121.19 M€ | 12 |
| Zizou-mercato | 94.98 M€ | 114.53 M€ | 12 |

## New players

| Club | Player | Position | Value |
|---|---|---|---|
| AJ Auxerre | D. Namaso | FW | 5.83 M€ |
| AJ Auxerre | C. Archer | FW | 5.71 M€ |
| AJ Auxerre | K. Danois | MF | 5.19 M€ |
| AJ Auxerre | R. Labeau Lascary | FW | 4.32 M€ |
| AJ Auxerre | N. Ahamada | MF | 3.95 M€ |
| AJ Auxerre | R. Faivre | MF | 3.94 M€ |
| AJ Auxerre | C. Akpa | DF | 3.75 M€ |
| AJ Auxerre | B. Okoh | DF | 3.66 M€ |
| AJ Auxerre | S. Diomandé | DF | 3.50 M€ |
| AJ Auxerre | L. Sy | DF | 3.20 M€ |
| AJ Auxerre | M. Diop | GK | 3.15 M€ |
| AJ Auxerre | P. Nardi | GK | 3.00 M€ |
| AJ Auxerre | A. Piedfort | MF | 2.99 M€ |
| AJ Auxerre | A. Zossou | FW | 2.98 M€ |
| AJ Auxerre | M. Senaya | DF | 2.96 M€ |
| AJ Auxerre | A. Tuanzebe | DF | 2.94 M€ |
| AJ Auxerre | F. Oppegård | DF | 2.89 M€ |
| AJ Auxerre | X. Wei | FW | 2.86 M€ |
| AJ Auxerre | R. Mandengue | MF | 2.86 M€ |
| AJ Auxerre | L. Dioubaté | MF | 2.86 M€ |
| AJ Auxerre | Y. Zaddy | MF | 2.86 M€ |
| AJ Auxerre | C. Makosso | DF | 2.86 M€ |
| AJ Auxerre | A. Dioussé | MF | 2.86 M€ |
| AJ Auxerre | E. Legros | DF | 2.86 M€ |
| AJ Auxerre | A. Petit Dol | DF | 2.86 M€ |
| AJ Auxerre | AT. Zoukrou | DF | 2.86 M€ |
| AJ Auxerre | E. Maddy | FW | 2.86 M€ |
| AJ Auxerre | R. Rodin | FW | 2.86 M€ |
| AJ Auxerre | P. Ekwah | MF | 2.86 M€ |
| AJ Auxerre | M. Cissokho | FW | 2.86 M€ |
| AJ Auxerre | T. Devernois | MF | 2.86 M€ |
| AJ Auxerre | T. Siwe | DF | 2.86 M€ |
| AJ Auxerre | S. Fofana | DF | 2.86 M€ |
| Angers SCO | A. Lopes | GK | 6.00 M€ |
| Angers SCO | A. Sbaï | FW | 5.17 M€ |
| Angers SCO | A. El Ouazzani | FW | 4.86 M€ |
| Angers SCO | H. Belkebla | MF | 4.61 M€ |
| Angers SCO | Y. Belkhdim | MF | 3.84 M€ |
| Angers SCO | J. Lefort | DF | 3.70 M€ |
| Angers SCO | O. Camara | DF | 3.64 M€ |
| Angers SCO | C. Arcus | DF | 3.57 M€ |
| Angers SCO | L. Raolisoa | MF | 3.45 M€ |
| Angers SCO | U. Simbakoli | FW | 3.39 M€ |
| Angers SCO | P. Peter | FW | 3.15 M€ |
| Angers SCO | M. Zinga | GK | 3.00 M€ |
| Angers SCO | O. Pona | GK | 3.00 M€ |
| Angers SCO | L. Mouton | MF | 2.99 M€ |
| Angers SCO | J. Kalulu | DF | 2.82 M€ |
| Angers SCO | J. Allevinah | FW | 2.79 M€ |
| Angers SCO | M. Diallo | FW | 2.70 M€ |
| Angers SCO | H. Djibirin | FW | 2.70 M€ |
| Angers SCO | M. Gernigon | DF | 2.70 M€ |
| Angers SCO | A. Bermont | MF | 2.70 M€ |
| Angers SCO | M. Louër | DF | 2.70 M€ |
| Angers SCO | E. Biumla | DF | 2.70 M€ |
| Angers SCO | B. Diatta | MF | 2.70 M€ |
| AS Monaco | L. Camara | MF | 11.64 M€ |
| AS Monaco | M. Abline | FW | 11.18 M€ |
| AS Monaco | L. Hradecky | GK | 10.34 M€ |
| AS Monaco | S. Sané | DF | 8.16 M€ |
| AS Monaco | M. Coulibaly | MF | 7.77 M€ |
| AS Monaco | A. Fati | FW | 7.72 M€ |
| AS Monaco | F. Nazinho | DF | 7.23 M€ |
| AS Monaco | M. Detourbet | FW | 6.10 M€ |
| AS Monaco | J. Teze | DF | 6.08 M€ |
| AS Monaco | E. Diop | MF | 5.97 M€ |
| AS Monaco | P. Brunner | FW | 5.93 M€ |
| AS Monaco | M. Biereth | FW | 5.47 M€ |
| AS Monaco | O. Vanderson | DF | 5.42 M€ |
| AS Monaco | E. Dier | DF | 5.32 M€ |
| AS Monaco | S. Benzahra | FW | 4.75 M€ |
| AS Monaco | O. Konaté | FW | 4.75 M€ |
| AS Monaco | J. Stawiecki | GK | 4.75 M€ |
| AS Monaco | A. Soubeir | MF | 4.72 M€ |
| AS Monaco | C. Mawissa | DF | 4.70 M€ |
| AS Monaco | M. Salisu | DF | 4.70 M€ |
| AS Monaco | I. Touré | DF | 4.69 M€ |
| AS Monaco | S. Idumbo | MF | 4.69 M€ |
| AS Monaco | P. Cabral | MF | 4.69 M€ |
| AS Monaco | S. Nibombe | DF | 4.69 M€ |
| ESTAC Troyes | P. Beach | GK | 3.66 M€ |
| ESTAC Troyes | A. Mille | MF | 3.64 M€ |
| ESTAC Troyes | M. Ifnaoui | MF | 3.59 M€ |
| ESTAC Troyes | M. Diop | MF | 3.58 M€ |
| ESTAC Troyes | H. Konaté | GK | 3.00 M€ |
| ESTAC Troyes | Z. Boucher | GK | 3.00 M€ |
| ESTAC Troyes | A. Monfray | DF | 2.81 M€ |
| ESTAC Troyes | J. Diaz | DF | 2.81 M€ |
| ESTAC Troyes | J. Le Douaron | FW | 2.79 M€ |
| ESTAC Troyes | D. Karim | MF | 2.70 M€ |
| ESTAC Troyes | R. Ripart | FW | 2.37 M€ |
| ESTAC Troyes | I. Boura | DF | 2.26 M€ |
| ESTAC Troyes | T. Nkada | FW | 2.25 M€ |
| ESTAC Troyes | Y. Titi | DF | 2.25 M€ |
| ESTAC Troyes | K. Diawara | FW | 2.24 M€ |
| ESTAC Troyes | I. Gomis | MF | 2.24 M€ |
| ESTAC Troyes | Y. Koné | FW | 2.24 M€ |
| ESTAC Troyes | I. Traoré | FW | 2.24 M€ |
| ESTAC Troyes | C. Batola | FW | 2.24 M€ |
| ESTAC Troyes | A. Ouzenadji | DF | 2.24 M€ |
| ESTAC Troyes | I. Soukouna | MF | 2.24 M€ |
| ESTAC Troyes | L. Maronnier | DF | 2.24 M€ |
| ESTAC Troyes | H. Picard | MF | 2.24 M€ |
| ESTAC Troyes | T. Akpakoun | DF | 2.24 M€ |
| ESTAC Troyes | A. Phliponeau | MF | 2.24 M€ |
| ESTAC Troyes | A. Diakité | FW | 2.24 M€ |
| ESTAC Troyes | R. Murcy | MF | 2.24 M€ |
| ESTAC Troyes | P. Gozzi | DF | 2.24 M€ |
| ESTAC Troyes | N. Donkor | DF | 2.24 M€ |
| FC Lorient | Y. Myogo | GK | 7.35 M€ |
| FC Lorient | J. Makengo | MF | 6.51 M€ |
| FC Lorient | A. Kouassi | DF | 5.13 M€ |
| FC Lorient | I. Jensen | FW | 5.06 M€ |
| FC Lorient | A. Tosin | FW | 5.00 M€ |
| FC Lorient | N. Cadiou | MF | 4.74 M€ |
| FC Lorient | A. Avom | MF | 4.71 M€ |
| FC Lorient | M. Talbi | DF | 4.66 M€ |
| FC Lorient | T. Le Bris | MF | 4.35 M€ |
| FC Lorient | I. Baldé | FW | 3.99 M€ |
| FC Lorient | D. Sylla | DF | 3.75 M€ |
| FC Lorient | N. Mbamba | MF | 3.57 M€ |
| FC Lorient | N. Adjei | DF | 3.43 M€ |
| FC Lorient | G. Bernardeau | MF | 3.41 M€ |
| FC Lorient | N. Obaretin | DF | 3.31 M€ |
| FC Lorient | M. Bamba | FW | 3.31 M€ |
| FC Lorient | M. Koné | FW | 3.31 M€ |
| FC Lorient | P. Katseris | MF | 3.31 M€ |
| FC Lorient | A. Mouledous | MF | 3.31 M€ |
| FC Lorient | B. Kamara | GK | 3.31 M€ |
| FC Lorient | S. Kuzmic | DF | 3.31 M€ |
| FC Lorient | B. Leroy | GK | 3.31 M€ |
| FC Lorient | A. Georgen | DF | 3.31 M€ |
| FC Lorient | S. Faye | FW | 3.31 M€ |
| FC Lorient | D. Semedo | MF | 3.31 M€ |
| FC Lorient | B. Fadiga | MF | 3.31 M€ |
| FC Lorient | F. Mendy | DF | 3.31 M€ |
| FC Lorient | I. Touré | DF | 3.31 M€ |
| Le Havre AC | J. Maja | FW | 4.80 M€ |
| Le Havre AC | R. Ndiaye | MF | 4.53 M€ |
| Le Havre AC | J. Mwanga | MF | 4.16 M€ |
| Le Havre AC | A. Richardson | MF | 3.93 M€ |
| Le Havre AC | M. Samatta | FW | 3.48 M€ |
| Le Havre AC | A. Seko | DF | 3.29 M€ |
| Le Havre AC | F. Doucouré | DF | 3.11 M€ |
| Le Havre AC | S. Ebonog | MF | 3.03 M€ |
| Le Havre AC | L. Mpasi-Nzau | GK | 3.00 M€ |
| Le Havre AC | P. Argney | GK | 3.00 M€ |
| Le Havre AC | K. Mizuta | MF | 2.90 M€ |
| Le Havre AC | R. Fofana | FW | 2.82 M€ |
| Le Havre AC | I. Bouneb | MF | 2.57 M€ |
| Le Havre AC | V. Sasso | DF | 2.55 M€ |
| Le Havre AC | A. Thouba | DF | 2.55 M€ |
| Le Havre AC | E. Jelert | DF | 2.55 M€ |
| Le Havre AC | J. Tincrès | FW | 2.54 M€ |
| Le Havre AC | S. Nakamura | MF | 2.54 M€ |
| Le Havre AC | M. Bodmer | MF | 2.54 M€ |
| Le Havre AC | G.N. Zohouri | MF | 2.54 M€ |
| Le Havre AC | F. Mambimbi | FW | 2.54 M€ |
| Le Havre AC | T. Pembélé | DF | 2.54 M€ |
| Le Havre AC | G. Kyeremeh | FW | 2.54 M€ |
| Le Havre AC | D. Ouziad | DF | 2.54 M€ |
| Le Havre AC | S. Zagadou | DF | 2.54 M€ |
| Le Havre AC | E. Koffi | DF | 2.54 M€ |
| Le Havre AC | D. Mosengo | MF | 2.54 M€ |
| Le Havre AC | E. Logbo | FW | 2.54 M€ |
| Le Havre AC | G. Gomis | DF | 2.54 M€ |
| Le Mans FC | L. Mafouta | FW | 3.62 M€ |
| Le Mans FC | N. Kocik | GK | 3.00 M€ |
| Le Mans FC | E. Hatfout | GK | 3.00 M€ |
| Le Mans FC | D. Sidibé | DF | 2.55 M€ |
| Le Mans FC | L. Calodat | DF | 2.50 M€ |
| Le Mans FC | D. Gueye | FW | 2.49 M€ |
| Le Mans FC | L. Buades | DF | 2.45 M€ |
| Le Mans FC | S. Yohou | DF | 2.45 M€ |
| Le Mans FC | A. Rabillard | FW | 2.40 M€ |
| Le Mans FC | A. Lauray | MF | 2.05 M€ |
| Le Mans FC | E. Colas | FW | 2.02 M€ |
| Le Mans FC | Y. Larouci | DF | 2.01 M€ |
| Le Mans FC | J. Vercruysse | MF | 2.01 M€ |
| Le Mans FC | B. Brahimi | MF | 2.00 M€ |
| Le Mans FC | M. Rossignol | MF | 2.00 M€ |
| Le Mans FC | L. Bretelle | MF | 2.00 M€ |
| Le Mans FC | H. Voyer | DF | 2.00 M€ |
| Le Mans FC | R. Bamba | DF | 2.00 M€ |
| Le Mans FC | R. Torrente | DF | 2.00 M€ |
| Le Mans FC | T. Eyoum | DF | 2.00 M€ |
| Le Mans FC | E. Quarshie | MF | 2.00 M€ |
| Le Mans FC | E. Vagner | FW | 2.00 M€ |
| Le Mans FC | A. Bourabaa | MF | 2.00 M€ |
| Le Mans FC | D. Traoré | MF | 2.00 M€ |
| Le Mans FC | W. Harhouz | FW | 2.00 M€ |
| Le Mans FC | N. Boissé | DF | 2.00 M€ |
| Lille OSC | B. Özer | GK | 13.45 M€ |
| Lille OSC | H. Arnar Haraldsson | MF | 12.74 M€ |
| Lille OSC | A. Ueda | FW | 11.99 M€ |
| Lille OSC | R. Perraud | DF | 10.62 M€ |
| Lille OSC | O. Giroud | FW | 9.98 M€ |
| Lille OSC | N. Ngoy | DF | 8.87 M€ |
| Lille OSC | N. Bentaleb | MF | 7.53 M€ |
| Lille OSC | B. Onal | FW | 7.51 M€ |
| Lille OSC | D. Bakwa | FW | 6.88 M€ |
| Lille OSC | E. Mbappé | MF | 6.80 M€ |
| Lille OSC | M. Kjaergaard | MF | 6.42 M€ |
| Lille OSC | N. Mukau | MF | 6.07 M€ |
| Lille OSC | T. Santos | DF | 5.58 M€ |
| Lille OSC | V. Alessandro | DF | 5.37 M€ |
| Lille OSC | O. Gill | GK | 5.29 M€ |
| Lille OSC | I. Cossier | DF | 4.95 M€ |
| Lille OSC | O. Sahraoui | FW | 4.87 M€ |
| Lille OSC | G. Perrin | MF | 4.86 M€ |
| Lille OSC | T. Nianzou | DF | 4.85 M€ |
| Lille OSC | S. Boussadia | MF | 4.84 M€ |
| Lille OSC | H. Igamane | FW | 4.82 M€ |
| Lille OSC | C. Verdonk | DF | 4.82 M€ |
| Lille OSC | S. Diaoune | FW | 4.81 M€ |
| Lille OSC | T. Morais | FW | 4.81 M€ |
| Lille OSC | A. Bodart | GK | 4.80 M€ |
| Lille OSC | L. Srdanovic | DF | 4.80 M€ |
| Lille OSC | M. Goffi | DF | 4.80 M€ |
| OGC Nice | M. Amoura | FW | 7.66 M€ |
| OGC Nice | S. Diop | MF | 5.62 M€ |
| OGC Nice | G. Hein | MF | 4.71 M€ |
| OGC Nice | A. Witsel | MF | 4.69 M€ |
| OGC Nice | J. Clauss | DF | 4.63 M€ |
| OGC Nice | L. Abergel | MF | 4.39 M€ |
| OGC Nice | Y. Ndayishimiye | DF | 4.11 M€ |
| OGC Nice | M. Sanson | MF | 3.78 M€ |
| OGC Nice | H. Boudaoui | MF | 3.65 M€ |
| OGC Nice | A. Abdi | DF | 3.36 M€ |
| OGC Nice | X. Mandza | DF | 3.36 M€ |
| OGC Nice | A. Mendy | DF | 3.35 M€ |
| OGC Nice | N. Nkounkou | DF | 3.29 M€ |
| OGC Nice | T. Boulhendi | GK | 3.28 M€ |
| OGC Nice | D. Morana | FW | 3.22 M€ |
| OGC Nice | I. Jansson | FW | 3.21 M€ |
| OGC Nice | D. Coulibaly | MF | 3.21 M€ |
| OGC Nice | N. Laarej | MF | 3.21 M€ |
| OGC Nice | Z. Diallo | FW | 3.21 M€ |
| OGC Nice | P. Everton | MF | 3.21 M€ |
| OGC Nice | N. Ngoumou | MF | 3.21 M€ |
| OGC Nice | I. Camara | MF | 3.21 M€ |
| OGC Nice | A. Camara | MF | 3.21 M€ |
| OGC Nice | M. Bombito | DF | 3.21 M€ |
| OGC Nice | B. Mantsounga | DF | 3.21 M€ |
| OGC Nice | H. Koutoune | DF | 3.21 M€ |
| OGC Nice | M. Abdelmonem | DF | 3.21 M€ |
| Olympique de Marseille | I. Paixão | FW | 14.09 M€ |
| Olympique de Marseille | P. Højbjerg | MF | 12.96 M€ |
| Olympique de Marseille | J. de Lange | GK | 9.83 M€ |
| Olympique de Marseille | T. Weah | DF | 8.76 M€ |
| Olympique de Marseille | P. Emerson | DF | 8.46 M€ |
| Olympique de Marseille | N. Aguerd | DF | 7.91 M€ |
| Olympique de Marseille | A. Harit | MF | 6.67 M€ |
| Olympique de Marseille | B. Meité | DF | 5.61 M€ |
| Olympique de Marseille | C. Egan-Riley | DF | 5.30 M€ |
| Olympique de Marseille | K. Abdallah | FW | 4.82 M€ |
| Olympique de Marseille | T. Nnadi | MF | 4.79 M€ |
| Olympique de Marseille | G. Kondogbia | MF | 4.76 M€ |
| Olympique de Marseille | T. Vermot | GK | 4.76 M€ |
| Olympique de Marseille | T. Mmadi | FW | 4.75 M€ |
| Olympique de Marseille | F. Moumbagna | FW | 4.75 M€ |
| Olympique de Marseille | U. Garcia | DF | 4.75 M€ |
| Olympique de Marseille | K. Bezahaf | DF | 4.75 M€ |
| Olympique de Marseille | A. Koum | DF | 4.75 M€ |
| Olympique Lyonnais | D. Greif | GK | 12.89 M€ |
| Olympique Lyonnais | L. Openda | FW | 12.24 M€ |
| Olympique Lyonnais | T. Morton | MF | 11.43 M€ |
| Olympique Lyonnais | P. Šulc | MF | 10.58 M€ |
| Olympique Lyonnais | C. Mata | DF | 8.34 M€ |
| Olympique Lyonnais | V. Abner | DF | 7.36 M€ |
| Olympique Lyonnais | Z. Athekame | DF | 6.76 M€ |
| Olympique Lyonnais | K. Nakamura | FW | 6.50 M€ |
| Olympique Lyonnais | T. Tessmann | MF | 5.95 M€ |
| Olympique Lyonnais | E. Nuamah | FW | 5.85 M€ |
| Olympique Lyonnais | M. Bidstrup | MF | 5.75 M€ |
| Olympique Lyonnais | K. Merah | MF | 5.72 M€ |
| Olympique Lyonnais | F. Bacher | DF | 5.35 M€ |
| Olympique Lyonnais | K. Boudache | FW | 5.24 M€ |
| Olympique Lyonnais | J. Duranville | FW | 5.22 M€ |
| Olympique Lyonnais | M. Ouedraogo | DF | 5.21 M€ |
| Olympique Lyonnais | N. Nartey | MF | 4.88 M€ |
| Olympique Lyonnais | R. Kluivert | DF | 4.77 M€ |
| Olympique Lyonnais | A. Gomes Rodriguez | FW | 4.75 M€ |
| Olympique Lyonnais | J. Bengui | GK | 4.75 M€ |
| Olympique Lyonnais | R. Descamps | GK | 4.70 M€ |
| Olympique Lyonnais | R. Himbert | FW | 4.69 M€ |
| Olympique Lyonnais | P. Akouakou | MF | 4.69 M€ |
| Olympique Lyonnais | A. Hamdani | FW | 4.69 M€ |
| Olympique Lyonnais | S. Kango | DF | 4.69 M€ |
| Olympique Lyonnais | N. Kamara | DF | 4.69 M€ |
| Paris FC | L. Sinayoko | FW | 8.94 M€ |
| Paris FC | P. Pagis | FW | 8.13 M€ |
| Paris FC | I. Kebbal | MF | 7.16 M€ |
| Paris FC | K. Trapp | GK | 6.84 M€ |
| Paris FC | P. Lees-Melou | MF | 6.07 M€ |
| Paris FC | L. Koleosho | FW | 5.30 M€ |
| Paris FC | D. Coppola | DF | 4.59 M€ |
| Paris FC | M. Simon | FW | 4.59 M€ |
| Paris FC | M. Lopez | MF | 4.53 M€ |
| Paris FC | R. Matondo | MF | 4.36 M€ |
| Paris FC | M. Mbow | DF | 4.00 M€ |
| Paris FC | J. Krasso | FW | 3.88 M€ |
| Paris FC | A. Otávio | DF | 3.82 M€ |
| Paris FC | J. Ikoné | MF | 3.68 M€ |
| Paris FC | A. Camara | DF | 3.66 M€ |
| Paris FC | T. De Smet | DF | 3.47 M€ |
| Paris FC | N. Sangui | DF | 3.38 M€ |
| Paris FC | P. Zabi | MF | 3.37 M€ |
| Paris FC | O. Nkambadio | GK | 3.30 M€ |
| Paris FC | S. Chergui | DF | 3.28 M€ |
| Paris FC | V. Marchetti | MF | 3.25 M€ |
| Paris FC | O. Sissoko | FW | 3.24 M€ |
| Paris FC | H. Traoré | DF | 3.24 M€ |
| Paris FC | E. Mbemba | DF | 3.24 M€ |
| Paris FC | Y. Koré | DF | 3.24 M€ |
| Paris Saint-Germain | K. Kvaratskhelia | FW | 16.64 M€ |
| Paris Saint-Germain | D. Doué | MF | 14.98 M€ |
| Paris Saint-Germain | F. Torres | FW | 14.62 M€ |
| Paris Saint-Germain | M. Akliouche | MF | 14.12 M€ |
| Paris Saint-Germain | M. Safonov | GK | 13.88 M€ |
| Paris Saint-Germain | W. Pacho | DF | 13.01 M€ |
| Paris Saint-Germain | J. Neves | MF | 11.32 M€ |
| Paris Saint-Germain | M. Godts | FW | 8.93 M€ |
| Paris Saint-Germain | I. Zabarnyi | DF | 8.85 M€ |
| Paris Saint-Germain | L. Hernández | DF | 8.54 M€ |
| Paris Saint-Germain | S. Mayulu | MF | 8.16 M€ |
| Paris Saint-Germain | L. Beraldo | MF | 8.14 M€ |
| Paris Saint-Germain | L. Digne | DF | 8.03 M€ |
| Paris Saint-Germain | D. Fernández | MF | 6.84 M€ |
| Paris Saint-Germain | Q. Ndjantou | FW | 6.19 M€ |
| Paris Saint-Germain | D. Boly | DF | 6.17 M€ |
| RC Lens | F. Thauvin | MF | 16.08 M€ |
| RC Lens | O. Édouard | FW | 15.47 M€ |
| RC Lens | R. Risser | GK | 14.00 M€ |
| RC Lens | M. Udol | DF | 13.12 M€ |
| RC Lens | S. Baidoo | DF | 10.11 M€ |
| RC Lens | I. Ganiou | DF | 10.06 M€ |
| RC Lens | F. Ivanovic | FW | 9.78 M€ |
| RC Lens | T. Hazard | MF | 8.96 M€ |
| RC Lens | S. Abdulhamid | DF | 8.37 M€ |
| RC Lens | Y. Titraoui | MF | 8.18 M€ |
| RC Lens | M. Cuisance | MF | 8.17 M€ |
| RC Lens | M. Skoras | MF | 7.52 M€ |
| RC Lens | R. Aguilar | DF | 6.84 M€ |
| RC Lens | A. Bulatovic | MF | 6.64 M€ |
| RC Lens | A. Haidara | MF | 6.40 M€ |
| RC Lens | A. Sima | FW | 5.53 M€ |
| RC Lens | J. Kadile | FW | 5.38 M€ |
| RC Lens | M. Nawrocki | DF | 5.26 M€ |
| RC Lens | S. Sagnan | DF | 5.26 M€ |
| RC Lens | M. Gorgelin | GK | 5.25 M€ |
| RC Lens | R. Gurtner | GK | 5.25 M€ |
| RC Lens | N. Celik | DF | 5.25 M€ |
| RC Lens | M. Mesloub | FW | 5.25 M€ |
| RC Lens | K. Antonio | DF | 5.25 M€ |
| RC Lens | J. Chavez | DF | 5.25 M€ |
| Stade Brestois 29 | K. Doumbia | MF | 6.42 M€ |
| Stade Brestois 29 | J. Chotard | MF | 6.22 M€ |
| Stade Brestois 29 | K. Lala | DF | 4.70 M€ |
| Stade Brestois 29 | L. Tousart | MF | 4.25 M€ |
| Stade Brestois 29 | E. Selvik | GK | 4.22 M€ |
| Stade Brestois 29 | B. Locko | DF | 3.82 M€ |
| Stade Brestois 29 | G. Versini | MF | 3.62 M€ |
| Stade Brestois 29 | P. Mboup | FW | 3.52 M€ |
| Stade Brestois 29 | J. Nonge | MF | 3.27 M€ |
| Stade Brestois 29 | M. Baldé | FW | 3.25 M€ |
| Stade Brestois 29 | M. Lainé | FW | 3.25 M€ |
| Stade Brestois 29 | N. Edjouma | FW | 3.24 M€ |
| Stade Brestois 29 | M. Patouillet | GK | 3.24 M€ |
| Stade Brestois 29 | R. Cagnon | GK | 3.24 M€ |
| Stade Brestois 29 | M. Diambou | MF | 3.24 M€ |
| Stade Brestois 29 | D. N'Guessan | FW | 3.24 M€ |
| Stade Brestois 29 | L. Zogbé | DF | 3.24 M€ |
| Stade Brestois 29 | R. Le Guen | DF | 3.24 M€ |
| Stade Brestois 29 | J. Bourgault | DF | 3.24 M€ |
| Stade Rennais FC | E. Lepaul | FW | 16.12 M€ |
| Stade Rennais FC | A. Thomasson | MF | 10.72 M€ |
| Stade Rennais FC | V. Rongier | MF | 9.39 M€ |
| Stade Rennais FC | M. Al-Tamari | FW | 9.26 M€ |
| Stade Rennais FC | I. Soumaré | FW | 8.07 M€ |
| Stade Rennais FC | C. Cresswell | DF | 7.04 M€ |
| Stade Rennais FC | L. Blas | MF | 6.17 M€ |
| Stade Rennais FC | S. Szymanski | MF | 6.11 M€ |
| Stade Rennais FC | E. Mayenda | FW | 5.89 M€ |
| Stade Rennais FC | B. Dia | FW | 5.34 M€ |
| Stade Rennais FC | A. Ait Boudlal | DF | 5.07 M€ |
| Stade Rennais FC | P. Frankowski | DF | 4.97 M€ |
| Stade Rennais FC | A. Rouault | DF | 4.59 M€ |
| Stade Rennais FC | A. Seidu | DF | 4.55 M€ |
| Stade Rennais FC | B. Reynolds | DF | 4.55 M€ |
| Stade Rennais FC | D. Cissé | MF | 4.48 M€ |
| Stade Rennais FC | A. Nordin | FW | 4.26 M€ |
| Stade Rennais FC | M. Nagida | DF | 4.21 M€ |
| Stade Rennais FC | K. Belazzoug | GK | 4.08 M€ |
| Stade Rennais FC | N. Lemaitre | GK | 4.06 M€ |
| Stade Rennais FC | G. Oliveria | DF | 4.05 M€ |
| Stade Rennais FC | E. Legendre Quiñónez | FW | 4.05 M€ |
| Stade Rennais FC | A. Sishuba | MF | 4.05 M€ |
| Strasbourg | M. Godo | FW | 9.05 M€ |
| Strasbourg | F. Jorgensen | GK | 8.43 M€ |
| Strasbourg | J. Panichelli | FW | 8.39 M€ |
| Strasbourg | C. Harder | FW | 7.73 M€ |
| Strasbourg | S. Nanasi | MF | 7.08 M€ |
| Strasbourg | S. El Mourabet | MF | 6.82 M€ |
| Strasbourg | I. Doukouré | DF | 6.75 M€ |
| Strasbourg | G. Yassine | FW | 6.27 M€ |
| Strasbourg | G. Reyna | MF | 5.79 M€ |
| Strasbourg | S. Amo-Ameyaw | FW | 5.57 M€ |
| Strasbourg | J. Ortega | FW | 5.54 M€ |
| Strasbourg | O. Kellyman | MF | 5.47 M€ |
| Strasbourg | P. Demba Diop | MF | 5.23 M€ |
| Strasbourg | A. Omobamidele | DF | 5.20 M€ |
| Strasbourg | L. Høgsberg | DF | 5.07 M€ |
| Strasbourg | J. Oso | DF | 4.91 M€ |
| Strasbourg | D. Sousa | MF | 4.74 M€ |
| Strasbourg | J. Mitchell | DF | 4.64 M€ |
| Strasbourg | K. Coulibaly | DF | 4.38 M€ |
| Strasbourg | M. Del Blanco | DF | 4.32 M€ |
| Strasbourg | G. Antwi | DF | 4.31 M€ |
| Strasbourg | A. Smiechowski | GK | 4.28 M€ |
| Strasbourg | G. Kodia | FW | 4.28 M€ |
| Strasbourg | K. Olufadé | FW | 4.28 M€ |
| Strasbourg | D. Essugo | MF | 4.27 M€ |
| Strasbourg | F. Baldé | FW | 4.25 M€ |
| Strasbourg | H. Malonga | DF | 4.25 M€ |
| Strasbourg | Y. Becker | DF | 4.25 M€ |
| Strasbourg | M. Oyedele | MF | 4.25 M€ |
| Strasbourg | M. Piekutowski | GK | 4.25 M€ |
| Strasbourg | Y. Diémé | FW | 4.25 M€ |
| Strasbourg | B. Brantlind | MF | 4.25 M€ |
| Strasbourg | D. Washington | FW | 4.25 M€ |
| Strasbourg | T. Noubissie | MF | 4.25 M€ |
| Toulouse FC | G. Restes | GK | 8.83 M€ |
| Toulouse FC | A. Dønnum | MF | 7.26 M€ |
| Toulouse FC | C. Cásseres Jr. | MF | 7.12 M€ |
| Toulouse FC | T. Jorgensen | MF | 6.89 M€ |
| Toulouse FC | S. Hidalgo | FW | 6.24 M€ |
| Toulouse FC | R. Nicolaisen | DF | 5.23 M€ |
| Toulouse FC | M. McKenzie | DF | 5.11 M€ |
| Toulouse FC | J. Russell-Rowe | FW | 4.96 M€ |
| Toulouse FC | C. Tengstedt | FW | 4.78 M€ |
| Toulouse FC | N. Sigur | MF | 4.58 M€ |
| Toulouse FC | I. Diallo | DF | 4.11 M€ |
| Toulouse FC | C. Tapé | DF | 3.96 M€ |
| Toulouse FC | A. Vossah | MF | 3.80 M€ |
| Toulouse FC | M. Niflore | GK | 3.58 M€ |
| Toulouse FC | R. Messali | DF | 3.51 M€ |
| Toulouse FC | S. Oppong | FW | 3.51 M€ |
| Toulouse FC | I. Azizi | FW | 3.51 M€ |
| Toulouse FC | M. Sauer | MF | 3.50 M€ |
| Toulouse FC | W. Dardake | MF | 3.50 M€ |
| Toulouse FC | A. Amaaouch | MF | 3.50 M€ |
| Toulouse FC | J. Vignolo | FW | 3.50 M€ |
| Toulouse FC | N. Schmidt | MF | 3.50 M€ |
| Toulouse FC | M. Amougou | MF | 3.50 M€ |
| Toulouse FC | S. Koumbassa | DF | 3.50 M€ |
| Toulouse FC | A. Francis | MF | 3.50 M€ |
| Toulouse FC | M. Saka | MF | 3.50 M€ |
| Toulouse FC | D. Odogu | DF | 3.50 M€ |
| Toulouse FC | G. Bakhouche Piernas | DF | 3.50 M€ |
