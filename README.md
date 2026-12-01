# Trading — entraîneur de cycles de marché

Application web (PWA) d'entraînement à la lecture des cycles boursiers.
Le principe : on ne tope jamais le point exact, on reconnaît une **zone**,
on **dézoome**, et on **fractionne** ses entrées et ses sorties par paliers.

## Quatre jeux, un seul compte

L'accueil ouvre sur quatre tuiles : **TRADING**, **ROULETTE**, **BLACKJACK**, **POKER**,
chacune avec son solde et une phrase qui dit à quoi elle sert. Une barre en bas,
identique sur l'accueil, le salon et le compte, mène partout en un geste :
**ACCUEIL · EN LIGNE · CLASSEMENT · COMPTE**. Dans chaque jeu, le bouton **ACCUEIL**
est toujours en haut à droite.
Même compte, même pseudo, même photo, même série de jours — mais **une caisse par jeu**
et **un classement par jeu**.

| Jeu | Caisse de départ | Couleur |
|---|---|---|
| Trading | 10 000 $ | or |
| Roulette | 50 € | jaune doré |
| Blackjack | 200 € | vert |
| Poker | 500 € | rouge |

Les montants sont choisis pour que chaque jeu tienne une trentaine de coups à la mise
minimale : 5 € au blackjack, 1 € à la roulette, blindes de 5 et 10 au poker.
Caisse à zéro : recapitalisation et compteur de ruines propre au jeu.

### Roulette : vérification des gains

La table de gains est vérifiée automatiquement sur **les 37 numéros croisés avec les
49 mises possibles**, et le rendement simulé sur 20 000 tours converge vers −2,7 %
pour chaque type de mise, ce qui est la valeur théorique de la roulette européenne.

### Blackjack

Sabot de 6 jeux mélangé au générateur cryptographique, remélangé au quart restant.
Croupier à 16, reste à 17 même souple. Blackjack payé 3 contre 2, doublement,
séparation jusqu'à quatre mains. Pas d'assurance : c'est le pari le plus perdant
du blackjack et l'app explique pourquoi.

### Poker

Texas Hold'em à quatre, blindes 5 et 10. Évaluateur de main sur les 21 combinaisons
de 5 parmi 7, vérifié sur les dix catégories y compris la quinte à l'as bas.
Les adversaires décident sur la force réelle de leur main et la cote du pot,
avec une part d'imprévisible.

**Pots secondaires gérés** : un pot par palier d'engagement, personne ne peut
remporter plus qu'il n'a misé. La conservation des jetons est vérifiée sur
20 mains avec relances et tapis : aucun jeton créé ni perdu, aucun pot résiduel.

### Roulette

Roulette européenne : 37 cases, un seul zéro. La roue est dessinée au canvas,
la bille tourne en sens inverse, ralentit, rebondit sur les déflecteurs et se pose
dans la case. **Le numéro est tiré avant l'animation** par `crypto.getRandomValues`,
avec rejet du modulo pour éviter tout biais : la bille rejoint une case déjà décidée.

Mises acceptées : numéro plein (paie 35), douzaine et colonne (paient 2), rouge,
noir, pair, impair, 1 à 18, 19 à 36 (paient 1). Les jetons vont de 1 € à 25 €.
Le mode SIMPLE masque les douzaines et les colonnes.

Statistiques sur les 100, 1 000 ou 10 000 derniers tours du joueur, plus les
30 derniers numéros affichés. **L'app dit clairement que ces chiffres ne prédisent
rien** : chaque tour est indépendant et la banque garde 2,7 % de chaque mise.
C'est le contraire exact du trading, où les cycles ont une forme.

Caisse à zéro : recapitalisation à 50 € et compteur de ruines incrémenté.

## Jouer à plusieurs en ligne

Page `salon.html`, accessible depuis l'accueil. Roulette, blackjack et poker se
jouent à plusieurs en temps réel, sur le même tirage et le même sabot.

### Comment ça tient debout sans serveur de jeu

Le transport est **Supabase Realtime** (canaux Phoenix sur WebSocket), attaqué
directement en WebSocket dans `assets/js/temps-reel.js` : pas de bibliothèque,
un battement de cœur toutes les 25 s, reconnexion à intervalle doublant et
ré-inscription automatique aux canaux.

Deux canaux :

| Canal | Rôle |
|---|---|
| `realtime:hall` | qui est en ligne, quelles tables sont ouvertes |
| `realtime:salon:<CODE>` | une table, son état, ses actions, son chat |

**Le premier arrivé tient la table** (à égalité, le plus petit identifiant).
Tout le monde trie la même liste de présences et arrive donc au même hôte, sans
élection ni négociation, et un nouveau venu ne prend jamais la main en pleine partie.
L'hôte rediffuse l'état à chaque arrivée : le nouveau peut miser tout de suite.
Le bouton **INVITER** partage un lien qui ouvre directement la table chez l'ami,
et rejoindre par code place toujours dans le jeu de la table. L'hôte tire les numéros et les cartes, applique les actions reçues
et rediffuse l'**état complet** ; les autres n'envoient que des actions. Une
désynchronisation ne survit pas au message suivant. Si l'hôte s'en va, le
successeur est immédiat et relance la table si elle était figée en plein tour.

### Les caisses

Chacun mise sur **sa propre caisse**, celle de son jeu solo. La mise est débitée
chez le joueur au moment du geste et le gain recrédité au règlement : ce qu'on
gagne en ligne, on le garde hors ligne. Au poker, on amène une cave (jusqu'à
500 €) ; en quittant la table, le tapis retourne dans la caisse.

### Les cartes privées du poker

Chaque client génère une paire **RSA-OAEP 2048** au chargement et publie sa clé
publique dans sa présence. L'hôte chiffre les deux cartes de chaque joueur avec
la clé de ce joueur : les autres ne reçoivent qu'un bloc illisible. L'hôte, lui,
connaît la donne — c'est la limite inévitable d'un jeu sans serveur dédié, et
c'est dit clairement dans l'app.

### Ce qui est vérifié

Deux puis trois navigateurs rejoignent la même table : même numéro de roulette
partout, règlement correct de chaque caisse, cartes des autres illisibles, et
aucun jeton créé ni perdu sur quatre mains de poker avec relances et tapis.
Le départ de l'hôte en pleine main est testé aussi : le successeur est élu et
la table repart.

Les pots annexes du poker en ligne suivent la même logique que le solo :
répartition par paliers de mise, reste au premier gagnant. Le blackjack en ligne
rejoue les mêmes règles que le solo (croupier à 17, blackjack payé 3 contre 2).

## Prolonger une partie de trading

À la fin des manches prévues, si des bougies réelles existent après la dernière,
l'app propose de continuer : « encore 30 manches jouables, soit 6,3 ans de marché réel.
Rien n'est inventé. » On peut prolonger plusieurs fois, tant que la donnée existe.
Sinon le bilan s'affiche directement.

## Réglages avant chaque partie de trading

Tout se règle sur un seul écran, en deux étapes numérotées : **1. le marché**
(voir « Sept marchés » plus bas, avec le nombre de cycles disponibles) et
**2. deux curseurs** :

- **Ce que tu engages** — de 5 % à 100 % du portefeuille (100 % par défaut).
  Le reste est mis de côté et ne bouge pas.
- **Nombre de manches** — de 5 à 25, par pas de 1 (10 par défaut).
  Le cycle est découpé en autant de moments de décision.

## Classements et fiches

Deux onglets de jeu, puis les mesures propres à chaque jeu. **Appuyer sur un joueur
ouvre sa fiche** : ses chiffres des deux jeux, sa courbe d'argent et ses derniers
cycles. Un badge **SÉRIE** indique le nombre de jours d'affilée où il est venu jouer,
au trading comme à la roulette.

## L'accueil

En haut, ta carte de trading : ton portefeuille, sa courbe, et un bouton qui
**reprend la partie en cours** (au bon endroit, en un geste) ou lance un nouveau
cycle. Juste dessous, un bandeau résume où tu en es dans chaque jeu et ta série
de jours, puis les quatre tuiles de jeu et le **défi du jour**.

## Défi du jour

Page `defi.html`. Chaque jour, **le même cycle pour tout le monde**, tiré du
catalogue à partir de la date : chaque appareil tombe sur le même, sans serveur.
Dix manches, **un seul essai**, classement du jour sur la note de méthode (le
premier essai de chacun compte). Le cycle est enregistré avec le marché
`DÉFI AAAA-MM-JJ`, ce qui suffit à construire le classement. L'actif du jour est
révélé le lendemain, avec le podium de la veille.

## Tes stats

Sur la page compte : note moyenne, paliers par cycle, recul moyen avant de
décider, **où tombent tes achats dans le cycle** (zone basse, moitié basse,
tiède, près du sommet), courbe de ta note cycle après cycle, meilleur marché,
et **ton angle mort** : le conseil le plus utile tiré de ton historique.
Ces mesures sont enregistrées avec chaque cycle (colonne `detail`).

## Liquid glass

Toutes les surfaces (cartes, tuiles, boutons secondaires, barres du haut, carte
de décision du trading, feuilles d'aide) sont en verre dépoli : fond translucide,
flou et saturation de ce qui est derrière, reflet sur l'arête haute. Un fond
lumineux (bleu pétrole et or) derrière l'app donne de la matière au verre.
La **barre du bas** est une pilule de verre flottante avec **quatre icônes**
(accueil, jouer en ligne, classement, compte), chacune avec son nom pour les
lecteurs d'écran. Sans flou disponible, la barre garde un fond teinté lisible.

## Personnaliser

Page compte, section **Personnaliser**, comme les réglages d'un iPhone :

- **Couleur** : or, émeraude, saphir, rubis ou améthyste. Boutons, onglets et
  étiquettes suivent partout ; chaque jeu garde sa couleur propre.
- **Effet verre** : intense, léger ou opaque (aucun flou : plus lisible au soleil,
  plus léger pour les vieux téléphones).
- **Taille du texte** : normale ou grande, toute l'interface grandit d'un cran.
- **Affichage** SIMPLE ou PRO, **effets sonores**, **vibrations** (Android ;
  l'iPhone ne les autorise pas aux sites), **conseils de jeu**, obligation de dézoomer,
  rappel quotidien.

## Conseils de jeu

- **Blackjack** : la stratégie de base mathématique (6 jeux, croupier à 17,
  doublement après séparation). Le bouton du meilleur coup s'illumine, avec la
  raison en une phrase (« 16 contre un 6 : laisse le croupier prendre le risque »).
- **Poker** : tes chances de gagner, estimées en rejouant 400 fois au hasard les
  cartes que tu ne vois pas, comparées à la cote du pot : suivre est-il rentable ?
- Même chose aux tables en ligne. Désactivable dans Personnaliser.

## Succès

Douze objectifs sur les quatre jeux (premier cycle, 4 paliers sur un cycle, note de
méthode +12, défi relevé, 7 et 30 jours d'affilée, 100 tours de roulette…), avec
leur progression. Les quatre plus proches s'affichent d'abord ; un succès débloqué
est annoncé une fois, en haut de l'écran.

## Vérifications automatiques

`npm test` sert le dépôt en local, simule Supabase (REST et temps réel) et pilote
Chromium sur chaque jeu : règlements exacts, conservation des jetons, synchronisation,
sécurité, multijoueur à deux navigateurs, personnalisation, conseils, et absence de
débordement sur des écrans de 320, 390 et 430 px. La même batterie tourne sur GitHub
à chaque modification (`.github/workflows/tests.yml`).

## Comment jouer

Chaque jeu a un bouton **?** en haut. Il ouvre trois étapes simples, et s'ouvre
tout seul à la première visite. Les boutons disent quoi faire ensuite :
« TOUCHE UNE CASE POUR MISER », « DISTRIBUER · 5 € », etc.

## Charte « terminal doré »

Nuit, or, chiffres en JetBrains Mono, titres en Space Grotesk. Chaque jeu garde
sa couleur (or, jaune, vert, rouge) sur le bord haut de sa tuile et de sa caisse.

## Partie interrompue, partie reprise

La partie de trading est sauvegardée à chaque manche. Si l'app se ferme (appel,
écran verrouillé, retour à l'accueil), l'écran de réglages propose **REPRENDRE**
au bon endroit, et la tuile TRADING de l'accueil affiche « PARTIE EN COURS ».

## Deux modes, une seule progression

Bascule **SIMPLE / PRO** en haut de chaque écran. Même compte, même portefeuille,
même scoring : seule la densité d'information change. SIMPLE affiche des mots et
des gestes, PRO affiche les chiffres, les axes et le détail décision par décision.

Un nouveau compte démarre en SIMPLE ; le choix est ensuite mémorisé.

## Sept marchés

Le marché se choisit sur l'écran de réglages du trading, en un mot :

| Marché | Contenu |
|---|---|
| TOUT | les 38 actifs |
| CRYPTO | Bitcoin, Ethereum, XRP, Litecoin, Cardano, Dogecoin, Solana, Chainlink |
| INDICES | S&P 500 depuis 1950, Nasdaq depuis 1971, SPY |
| GÉANTES | Apple, Microsoft, Amazon, Alphabet, Meta, Nvidia, Tesla, JPMorgan… |
| AGITÉES | les huit actions au repli moyen le plus fort, mesuré sur leur historique |
| SECTEURS | tech, énergie, santé, banque, conso, défense |
| ENTREPRISE | une entreprise précise, choisie par recherche |

**391 cycles** au total, répartis en trois formes pour éviter que tout finisse toujours en hausse :

- **cycle complet** — du sommet au sommet suivant (158)
- **descente seule** — la partie s'arrête au creux, aucune reprise (65)
- **après l'euphorie** — on entre en pleine hausse et on finit dans la rechute (134)

Mesuré sur l'ensemble : **53 % finissent plus haut que la première décision, 47 % plus bas**,
médiane +5 %. Le léger biais haussier restant est celui du marché lui-même, pas du jeu. L'actif et la période restent cachés jusqu'à la fin du cycle,
même quand on choisit l'entreprise soi-même.

Les séries de prix sont chargées à la demande : le catalogue pèse 32 Ko, chaque
actif environ 50 Ko, et seul l'actif joué est téléchargé.

## Le recul disponible

Chaque partie donne accès à **jusqu'à 20 ans d'historique** avant la première
décision, quand la donnée existe : médiane 10,7 ans, 207 cycles sur 391 offrent
10 ans ou plus, 41 en offrent 20.

Le graphique change d'unité en dézoomant, comme une vraie plateforme :
bougies **hebdomadaires** jusqu'à 6 ans de large, **mensuelles** de 6 à 13 ans,
**trimestrielles** au-delà. L'unité est affichée à côté de la durée
(« 20 ANS · TRIM. »). Ce sont toujours de vraies bougies, jamais une ligne.

## Les niveaux

Le coût d'un niveau augmente à chaque palier : 7 bonnes décisions pour passer au
niveau 2, 10 pour le 3, 13 pour le 4, 16 pour le 5. **Un niveau sur cinq est doublé** :
38 pour atteindre le niveau 6, 68 pour le niveau 11. Atteindre le niveau 6 demande
84 bonnes décisions au total, soit une quinzaine de cycles bien joués.

## Le portefeuille

Tout le monde commence avec **10 000 $**. Ce portefeuille suit d'un cycle à l'autre :
il n'est pas remis à zéro entre deux parties. S'il tombe sous 500 $, le joueur est
recapitalisé à 10 000 $ et son compteur de **ruines** augmente d'une unité. Ce compteur
est affiché à côté de son nom au classement.

Trois mesures de comparaison, une phrase d'explication pour chacune dans l'app :

- **ARGENT** — ce qu'il reste dans le portefeuille.
- **GAIN** — tout ce qui a été gagné ou perdu depuis le premier cycle, ruines comprises.
- **DÉCISIONS** — sur 100 décisions, combien étaient dans la bonne zone du cycle.

## Les gestes

Glisser à droite pour **ACHETER**, à gauche pour **ATTENDRE**, vers le haut pour
**ENCAISSER**. Le pourcentage engagé va de 5 % à 100 % : deux repères sont dessinés
sur la jauge à 35 % et 66 %, et la tranche est nommée pendant le geste
(PALIER, GROS, TRÈS GROS, TOUT). Rien n'est interdit, mais le bilan pénalise
la concentration et récompense le fractionnement.

## Obligation de dézoomer

**Désactivée par défaut.** Elle s'active depuis la page compte, section Réglages.
Activée, la consigne pointe explicitement le bouton de dézoom, la carte affiche
« DÉZOOME D'ABORD », et un geste tenté trop tôt fait vibrer la carte.

## Rappel quotidien

Une notification par jour, activable depuis la page compte.

Sur iPhone, l'app doit d'abord être installée sur l'écran d'accueil : Safari seul
n'autorise pas les notifications. L'envoi est fait par `.github/workflows/rappel.yml`,
qui lit les abonnés dans Supabase et appelle `tools/rappel.mjs`. Deux secrets sont
à créer dans **Settings → Secrets and variables → Actions** du dépôt :

- `VAPID_PRIVATE` — clé privée des notifications
- `SUPABASE_SERVICE` — clé `service_role` du projet Supabase

Sans ces deux secrets, la tâche s'arrête proprement en le signalant (avertissement,
pas d'échec rouge chaque jour).

## Arborescence

```
index.html                 accueil (reprise de partie, choix du mode)
login.html                 connexion
signup.html                création de compte
app.html                   le jeu (graphique, swipe, bilan de cycle)
roulette.html              roulette solo
blackjack.html             blackjack solo
poker.html                 poker solo
salon.html                 jouer à plusieurs (hall + table)
profil.html                caisses, stats, classement, historique, réglages
defi.html                  défi du jour et son classement
manifest.webmanifest       métadonnées PWA (nom « Trading », icônes)
sw.js                      service worker : jeu disponible hors connexion
assets/css/style.css       design system complet
assets/css/salon.css       styles propres aux tables en ligne
assets/js/core.js          outils, état global, persistance locale
assets/js/audio.js         effets sonores
assets/data/catalogue.js   catalogue des 38 actifs + 391 cycles
assets/data/S_*.js         une série de prix par actif, chargée à la demande
assets/js/score.js         notation par zone de cycle
assets/js/chart.js         moteur de rendu des bougies japonaises
assets/js/game.js          logique de jeu, swipe, reveal, bilan
assets/js/ui.js            barre de missions, classement, level up, calibration
assets/js/cloud.js         Supabase (auth + sauvegarde)
assets/js/regles.js        règles pures des cartes, partagées solo et en ligne
assets/js/roue.js          rendu et animation de la roue, partagés
assets/js/roulette.js      roulette solo
assets/js/blackjack.js     blackjack solo
assets/js/poker.js         poker solo contre trois adversaires
assets/js/temps-reel.js    client Supabase Realtime (Phoenix sur WebSocket)
assets/js/salon.js         hall, tables, élection de l'hôte, clés RSA, chat
assets/js/salon-jeux.js    les trois moteurs de jeu en ligne
assets/js/salon-ui.js      affichage et boutons des tables en ligne
assets/js/app.js           amorçage de la page de jeu
assets/js/home.js          amorçage de l'accueil
assets/js/auth.js          amorçage des pages connexion / inscription
assets/js/profil.js        amorçage de la page compte
assets/js/defi.js          page du défi du jour
assets/js/notif.js         abonnement au rappel quotidien
tools/rappel.mjs           envoi des rappels (exécuté par GitHub Actions)
assets/sounds/*.mp3        effets sonores
assets/icons/*.png         icônes d'application
```

## Les icônes

Toutes générées à partir de la même image source (bougies 3D + flèche).

- `icon-180.png` (180x180) : écran d'accueil iPhone
- `icon-192.png` / `icon-512.png` : Android et splash screen
- `icon-512-maskable.png` : version à marge large, pour le rognage circulaire d'Android
- `icon-1024.png` : master
- `logo.png` : version détourée sur fond transparent, affichée dans l'interface sombre
- `favicon.png`, `icon-152.png`, `icon-120.png`, `icon-64.png`, `icon-32.png` : tailles secondaires

Pour changer d'icône : remplacer ces fichiers en gardant les mêmes noms.
Le nom « Trading » vient de `manifest.webmanifest` et de la balise
`apple-mobile-web-app-title` présente dans chaque page.

## Données

Bougies hebdomadaires réelles issues de Financial Modeling Prep :
S&P 500 depuis 1950, Nasdaq Composite depuis 1971, Bitcoin depuis 2010.
29 cycles détectés automatiquement (repli minimum de 18 % sur actions,
45 % sur Bitcoin), du krach de 1973-74 à la bulle dot-com, 2008, le Covid
et les cycles Bitcoin.

Le scoring est toujours calculé par **zone** de cycle, jamais en binaire :
la position du prix entre le creux du cycle et le sommet précédent pour un
achat, entre le creux et le sommet suivant pour une prise de profits.

## Synchronisation

- Chaque modification (mise, gain, cycle joué) est enregistrée sur le téléphone
  **et** marquée « à envoyer ». L'envoi au serveur est regroupé toutes les 900 ms.
- Si l'envoi échoue (hors connexion, serveur lent), rien n'est perdu : au prochain
  chargement, la progression locale non envoyée **fait foi** et repart vers le serveur.
  Les cycles de trading joués hors connexion attendent dans une file et sont
  enregistrés au retour du réseau.
- En quittant la page, l'envoi en attente part immédiatement.
- Le jeton de connexion Supabase expire au bout d'une heure : il est renouvelé
  automatiquement et la requête est rejouée, sans déconnecter le joueur.
- Une mise quitte la caisse **au moment du geste** et c'est enregistré tout de suite :
  recharger la page en pleine main ne rend plus la mise.
- En ligne, chaque manche a un identifiant. Une mise débitée chez le joueur mais
  jamais prise en compte par l'hôte (clic trop tard, double tap, départ de l'hôte)
  est remboursée automatiquement.
- La déconnexion efface toutes les données du compte sur l'appareil.

Le service worker sert les pages et le code **réseau d'abord** : une correction
publiée arrive au prochain chargement, sans rien vider. Le cache ne sert qu'hors
connexion. Sons et icônes restent en cache d'abord.

## Sécurité

Tout ce qui vient d'un autre joueur (pseudo, message du salon, photo) est échappé
avant affichage. Une photo n'est acceptée que si c'est une vraie image encodée.

## Backend

Projet Supabase, tables `cyc_profiles` et `cyc_sessions`, sécurité au niveau
des lignes activée. L'URL et la clé publique sont dans `assets/js/cloud.js`.
La clé `anon` est publique par conception : les politiques RLS empêchent un
joueur de lire ou modifier les données d'un autre. Le même projet sert les
canaux Realtime des tables en ligne.

## Avertissement

Outil pédagogique. Aucune recommandation d'investissement, aucune promesse
de performance. Les performances passées ne préjugent pas des performances
futures.
