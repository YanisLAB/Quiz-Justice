# Migration du « Quiz entre potes » vers Vue 3 + serveur Node, hébergé sur Pterodactyl

Tu reprends un jeu de quiz multijoueur qui tient aujourd'hui dans un seul fichier `legacy/index.html` (servi par GitHub Pages, réseau en P2P via PeerJS, données dans le `localStorage` de l'organisateur). Tu dois en faire un vrai projet : client Vue 3, serveur Node qui fait autorité, base de données locale, déploiement sur mon home server via Pterodactyl.

**Le fonctionnement du jeu ne change pas.** Le fichier legacy est la référence : règles, barème, correction des réponses, textes des consignes de génération, enchaînement des écrans. Ce document résume et fixe les choix d'architecture ; en cas de doute sur un comportement, lis le code legacy et reproduis-le. Seuls les changements listés dans la section « Ce qui change volontairement » sont autorisés.

## Façon de travailler

1. Lis `legacy/index.html` en entier avant d'écrire du code.
2. Propose-moi un plan court : arborescence, liste des événements temps réel, schéma de la base, étapes. **Attends ma validation avant de coder.**
3. Avance par étapes (voir « Étapes »). À la fin de chaque étape : tests verts, `npm run build` OK, un commit clair, un résumé de 3 à 5 lignes. Arrête-toi pour que je valide avant l'étape suivante.
4. Si une décision n'est pas couverte ici et change le comportement visible, demande-moi.

**Git.** Tu travailles uniquement sur la branche `dev`. Un commit par étape, sur `dev`, puis `git push origin dev`. Ne touche jamais à `master` ni à `prod`. C'est moi qui fusionne `dev` dans `master` une fois que j'ai tout testé sur mon PC.

## Contexte

- **Développement** : sur mon PC, Windows 11 avec WSL2 Ubuntu et Node 24. Je teste tout en local (`npm run dev`) avant de mettre en production. Le projet doit tourner en local sans rien installer d'autre que Node.
- **Production** : Ubuntu Server 24.04, Pterodactyl Panel + Wings, Node **v24.17** dans l'image `ghcr.io/ptero-eggs/yolks:nodejs_24`.
- L'egg utilisé lance `git pull` + `npm install` au démarrage puis `node <MAIN FILE>` ; ce champ est limité à 16 caractères. Le point d'entrée sera donc un `start.js` à la racine.
- Pterodactyl fournit le port dans `SERVER_PORT`. Le serveur écoute sur `0.0.0.0`.
- Pterodactyl passe le serveur en « Running » quand une ligne précise apparaît dans la console : au démarrage, écris exactement une ligne `Quiz prêt sur le port <port>`.
- Ne touche à rien d'autre sur la machine : ports 80, 8080 et 2022 réservés, réseau Docker `pterodactyl0` à ne pas modifier.
- Au début, le site sera servi en **HTTP** (pas de domaine ni de HTTPS). N'utilise donc aucune API réservée aux contextes sécurisés sans repli : `crypto.randomUUID`, `navigator.clipboard` (garde le repli actuel : afficher la consigne et la sélectionner). Le site doit aussi fonctionner plus tard derrière un reverse proxy HTTPS : URLs relatives, chemin Socket.IO par défaut, pas d'URL absolue codée en dur.

## Stack imposée

- **TypeScript** partout, ES modules, `strict`.
- **Client** : Vue 3 (`<script setup lang="ts">`), Vite, Pinia, Vue Router. Pas de framework UI ni de Tailwind : CSS maison, variables CSS (tokens), styles `scoped` par composant.
- **Serveur** : Fastify (fichiers statiques du build + routes HTTP) et Socket.IO (temps réel, reconnexion automatique).
- **Base de données** : SQLite avec le module intégré `node:sqlite` (`DatabaseSync`). Il est en « release candidate » depuis Node 24.15, sans option à activer. Pas de dépendance native à compiler (pas de `better-sqlite3`) : l'image Pterodactyl n'a pas d'outils de compilation. Fichier : `process.env.DB_PATH` ou `./data/quiz.db` (`data/*.db` est hors Git). En dev comme en prod, rien à installer.
- **Génération automatique** : API Gemini de Google (palier gratuit), appelée uniquement par le serveur avec `fetch`, sans SDK. Détails dans la section « Génération automatique avec Gemini ». Le copier-coller avec claude.ai reste disponible à côté.
- **Tests** : Vitest (logique partagée et serveur) et Playwright (un test de bout en bout).
- Variables d'environnement chargées par `start.js` (et par le serveur de dev) avec `process.loadEnvFile('.env')` si le fichier existe. Pas de `dotenv`.

## Pourquoi SQLite local (décision prise)

Le serveur tourne en permanence et les données sont petites : quelques milliers de questions au plus. Une base SQLite dans le volume Pterodactyl n'a ni latence, ni quota, ni mise en veille, et se sauvegarde avec les sauvegardes Pterodactyl. En dev, c'est un simple fichier local. Pour se protéger d'une panne disque, et pour passer des données du dev à la prod, il y a un **export / import JSON complet**.

## Architecture

```
quiz-entre-potes/
├─ start.js                 # charge .env, NODE_ENV=production, importe dist/server/index.js
├─ legacy/index.html        # référence, jamais servi
├─ data/seed/*.json         # les 10 thèmes de base (versionnés)
├─ scripts/extract-seed.ts  # extraction unique des questions du legacy
├─ shared/                  # TS pur, sans dépendance, utilisé par le client et le serveur
│  ├─ types.ts
│  ├─ grading/              # normalisation, texte, nombres : port fidèle du legacy
│  ├─ scoring.ts            # points, bonus, ajustements
│  ├─ validate.ts           # équivalent de fromAny (validation des questions importées)
│  ├─ prompts.ts            # consignes à copier-coller et pour Gemini, règles reprises du legacy
│  ├─ palette.ts            # couleurs des catégories et des joueurs
│  └─ protocol.ts           # événements Socket.IO typés (client → serveur, serveur → client)
├─ server/
│  ├─ index.ts              # Fastify + Socket.IO + statique + arrêt propre
│  ├─ config.ts
│  ├─ db/                   # connexion, migrations versionnées, un repository par table
│  ├─ seed.ts               # insère les thèmes de base au démarrage s'ils manquent (idempotent)
│  ├─ reserve/              # réserve par thème : tirage de la grille, questions jouées, manques
│  ├─ rooms/                # machine à états d'une partie, vues publiques par rôle, handlers
│  ├─ generation/           # client Gemini, file d'attente et quotas, reprises, tâches
│  └─ http/                 # routes REST : thèmes, réserve, consignes, import/export
└─ client/src/
   ├─ main.ts, router.ts, socket.ts
   ├─ stores/               # session (pseudo, pid, jeton d'organisateur), room, themes
   ├─ views/                # Accueil, Salle d'attente, Partie, Classement
   ├─ components/           # game/*, lobby/*, modals/*, ui/* (bouton, modale, puce, champ)
   └─ styles/               # tokens.css, base.css
```

### Le serveur fait autorité

PeerJS disparaît. Chaque room vit sur le serveur, qui garde l'état, corrige les réponses, gère le minuteur et envoie à chaque client la vue qui lui correspond.

- **Identités.** Un joueur garde un `pid` aléatoire dans le `localStorage` (comme aujourd'hui) pour se reconnecter après un rechargement. Le créateur d'une room reçoit un `hostToken` secret ; toute action d'organisateur le vérifie côté serveur.
- **Ce que voient les joueurs.** Pendant une question, ils reçoivent uniquement l'énoncé, les options, le type et l'unité, **jamais la réponse**. La réponse, l'explication et la tolérance n'arrivent qu'à la révélation. Les réponses des autres joueurs restent cachées jusqu'à la révélation.
- **Minuteur.** Le serveur envoie `endsAt` (timestamp) et son heure ; le client calcule le décalage et affiche le compte à rebours. Le passage automatique (temps écoulé ou tout le monde a répondu) est décidé par le serveur.
- **Persistance des rooms.** L'état de chaque room est enregistré en base à chaque changement (avec un délai court pour regrouper les écritures) et rechargé au démarrage. Un redémarrage Pterodactyl (mise à jour auto) ne casse pas une partie en cours ; les clients se reconnectent seuls. Une room inactive depuis plus de 3 heures est supprimée.
- **Limites.** 12 joueurs au plus (12 couleurs), corps de requête limité (1 Mo), limitation simple du nombre de requêtes sur les routes d'import et de génération, validation serveur de toutes les entrées. Aucun `v-html` sur du contenu venant des joueurs ou d'une IA.
- **Code d'organisateur (optionnel).** Si `HOST_CODE` est défini, créer une room, créer ou supprimer un thème et lancer une génération demandent ce code une fois (gardé dans le `localStorage`). Si la variable est vide, tout le monde peut créer une room, comme aujourd'hui.

### Données

Propose le schéma exact dans ton plan, avec au minimum :

- `themes` : id, nom, description, 5 catégories, thème de base ou perso, date de création.
- `questions` : id, thème, catégorie, niveau (1 à 3), type (qcm, num, txt), énoncé, données propres au type en JSON (options et bonne réponse ; valeur, plages pleine et demi, unité, options comme `yr`, `pk`, `alt`, `mm`, `bn`… ; réponses acceptées et refusées, réponse affichée), explication, clé normalisée pour repérer les doublons, origine (base, importée, générée), date d'ajout, **nombre de fois jouée, date de dernière partie**.
- `games` : historique des parties (thème ou mix, date, joueurs, scores, questions jouées).
- `rooms` : code, état JSON, dernière activité.

Il n'y a plus de « séries » : chaque thème a une réserve de questions (section suivante).

**Seed.** `scripts/extract-seed.ts` lit le legacy (charge la partie données du script dans un `vm` Node avec les helpers `Qm`, `Nm`, `Tx`, `VF`, `Y`) et écrit un JSON par thème dans `data/seed/`. Vérifie : 10 thèmes, 50 questions chacun, 10 par catégorie, aucun champ perdu. Ce script ne sert qu'une fois ; le serveur ne lit ensuite que `data/seed/`.

**Import / export.** Une route d'export renvoie toute la base utile (thèmes perso, questions avec leur état « jouée », historique) en JSON. La route d'import accepte ce même format, **et aussi le format de l'ancien site** : un objet `{ "qz-themes": …, "qz-sets": …, "qz-hist": …, "qz-pq": … }` copié depuis le `localStorage` legacy. Les questions des séries legacy rejoignent la réserve de leur thème ; `qz-pq` les marque comme jouées (correspondance par clé normalisée). Les doublons sont ignorés. Une petite section « Données » dans la salle d'attente (organisateur uniquement) propose ces deux boutons.

## Réserve de questions par thème

Le serveur sait exactement quelles questions ont été jouées. On ne génère donc que ce qui a été consommé.

- **Objectif** : chaque thème garde une réserve de **10 questions jamais jouées par catégorie**, soit 50 (constante `RESERVE_PER_CATEGORY`).
- **Grille d'une partie sur un thème** : 50 cartes, 10 par catégorie. On prend d'abord des questions jamais jouées, au hasard. S'il en manque, on complète avec celles jouées le moins récemment.
- **Une question compte comme jouée** seulement si sa carte a été choisie et la question révélée. Les cartes restées dans la grille ne comptent pas. La question interrompue par « Terminer la partie » ne compte pas non plus.
- **Mix** : X questions tirées dans tous les thèmes, réparties équitablement, d'abord parmi les jamais jouées. Chaque question jouée est décomptée de la réserve de son propre thème et de sa catégorie.
- **Calcul du manque** : pour chaque thème et chaque catégorie, `manque = 10 − questions jamais jouées`. Exemple : un mix où 5 questions de Science ont été jouées (2 en catégorie A, 3 en catégorie B) donne un manque de 5 en Science, et seulement en A (2) et B (3).
- **Ce qu'on génère** : exactement le manque, catégorie par catégorie, avec **les mêmes niveaux et les mêmes types que les questions consommées**. La réserve garde ainsi l'équilibre du legacy : 3 faciles, 4 moyennes et 3 difficiles par catégorie, et environ 5 QCM, 3 réponses en chiffres et 2 en mots (que des Vrai/Faux pour le thème Vrai ou faux).
- **Remplissage automatique** : à la fin de chaque partie, si Gemini est configuré, le serveur met en file une tâche qui comble le manque de chaque thème touché. Si le quota est atteint, le manque reste affiché et la tâche réessaie plus tard (au démarrage suivant, ou quand l'organisateur relance).
- **Affichage** : chaque carte de thème indique l'état de sa réserve (par exemple « 45 / 50 nouvelles », « 5 en cours de génération ») et la date de la dernière partie sur ce thème.
- **Lancer un thème dont la réserve est incomplète** : une fenêtre l'indique (« Il manque 5 questions jamais jouées pour ce thème ») et propose « Compléter maintenant », avec Gemini ou par copier-coller, ou « Jouer quand même », qui complète avec des questions déjà vues.
- **Compléter à la main** : depuis la carte d'un thème, l'organisateur peut lancer le remplissage, par Gemini ou par copier-coller. La consigne demande alors exactement le manque, avec le détail par catégorie, niveau et type.

## Fonctionnalités à conserver à l'identique

Vérifie chaque point dans le legacy et reproduis-le, textes compris.

- **Accueil** : pseudo et code de room pour rejoindre ; création de room ; lien d'invitation qui préremplit le code (route `/r/:code`, et redirection depuis l'ancien format `/#CODE`). Erreur claire si la room n'existe pas.
- **Salle d'attente (organisateur)** : code et lien d'invitation à copier, liste des joueurs, « Je joue aussi », réglages (nombre de questions, temps par question, mode « couleurs cachées »), règles du jeu, « Fermer la room », « Lancer la partie ». Les joueurs voient le thème choisi et ses catégories (sauf thème mystère).
- **Thèmes** : les 10 thèmes de base, les thèmes perso, « Thème mystère », « Mix de tous les thèmes », « + Nouveau thème ». Le choix d'un thème passe par la réserve (section précédente) au lieu de la question « déjà joué ? » et du choix de série.
  - Nouveau thème : nom (40 caractères max), description (300 max), deux voies.
    - Copier-coller : la consigne demande un objet `{ "cats": [5], "questions": [50] }`. Garde les 3 étapes affichées, « Voir la consigne » et les messages d'erreur du legacy, et ajoute un lien « Ouvrir claude.ai » (nouvel onglet vers `https://claude.ai/new`) à côté de « Copier la consigne ».
    - Gemini : une requête pour les catégories, puis les 50 questions.

    Les noms en double sont refusés.
  - Supprimer un thème perso, avec confirmation en deux clics.
  - Mystère : thème tiré au hasard parmi tous, caché à tout le monde (organisateur compris) jusqu'au lancement.
  - Mix : voir la réserve ; les catégories du mix sont les thèmes.
- **Partie** :
  - Grille façon tableau périodique.
  - À chaque tour, c'est un joueur différent qui choisit la carte, avec « Carte au hasard » ; l'organisateur peut tirer au hasard pour lui.
  - Mode couleurs cachées.
  - Carte avec catégorie et étoiles de difficulté.
  - QCM à 4 options mélangées par partie ; Vrai/Faux à 2 options dans l'ordre fixe Vrai puis Faux.
  - Réponse en chiffres avec tolérance ; réponse en mots avec correction souple.
  - Tout le monde répond en même temps. L'organisateur voit qui a répondu et a « Révéler les réponses » et « Terminer la partie ».
- **Révélation après chaque question** :
  - Bonne réponse, explication, tolérance, puis une ligne par joueur : réponse, verdict, étiquettes (Seul à trouver +1, Pile +1, Difficile +1, Organisateur ±) et points de la question.
  - L'organisateur change un verdict (faux, ½, juste) et ajoute ou retire des points.
  - Navigation : question précédente, retour à la plus récente, question suivante, ou « Bonus et malus de fin ».
  - **Aucun total cumulé** affiché avant le classement.
- **Terminer la partie** : depuis le choix de carte, la question et la révélation, avec confirmation en deux clics. La question en cours ne compte pas ; si aucune question n'a été jouée, retour à la salle d'attente.
- **Bonus et malus de fin**, puis **classement** dévoilé de la dernière à la première place, un joueur à la fois, avec les pastilles de couleur par catégorie réussie (sans les zéros). « Rejouer » ramène à la salle d'attente.
- **Barème** : juste 1, presque ½, bonus +1 pour une question ★★★, +1 si un seul joueur trouve (à partir de 2 joueurs), +1 pour un « pile » sur une estimation dont la plage n'est pas une valeur unique ; ajustements de l'organisateur par question et en fin de partie.
- **Correction** : port **fidèle** des fonctions legacy (`norm`, `lev`, `thr`, `near`, `gradeTxt`, `parseNum` avec k / millions / milliards / heures-minutes / minutes-secondes / options `mm` et `bn`, `gradeNum` avec plages, multiplicateurs `alt` et règle du signe, `grade`, `said`, `good`, `tolText`, `fnum` avec l'option année).
- **Consignes** : mêmes règles que le legacy (formats, exigence de faits sûrs, règle du Vrai ou faux, description des thèmes perso, liste des questions du thème à ne pas reprendre ni reformuler). Seuls le nombre de questions demandées et leur répartition changent : la consigne demande exactement le manque, avec le détail par catégorie, niveau et type. Tout vit dans `shared/prompts.ts`, utilisé pour le copier-coller et pour Gemini.
- **En-tête** : code de la room, pastilles des joueurs avec leur couleur, indicateur de connexion, bande de progression des cartes.
- **Fermeture de la room** : les joueurs voient « Room fermée ».
- Responsive : l'organisateur est souvent sur ordinateur, les joueurs sur téléphone.

## Génération automatique avec Gemini

- **Clé** : `GEMINI_API_KEY` dans le `.env` du serveur uniquement. Elle n'est jamais envoyée au navigateur ni écrite dans les logs. Le client demande au serveur si la génération est disponible (`GET /api/config`). Sans clé, les boutons Gemini n'apparaissent pas et seul le copier-coller est proposé ; le remplissage automatique est désactivé.
- **Appel** : `POST {GEMINI_BASE_URL}/v1beta/models/<modèle>:generateContent`, clé dans l'en-tête `x-goog-api-key`, avec `generationConfig.responseMimeType: "application/json"`. `GEMINI_BASE_URL` vaut `https://generativelanguage.googleapis.com` par défaut et sert à brancher un faux serveur dans les tests. Analyse la réponse avec la même tolérance que l'import (texte autour du JSON), puis valide avec `validate.ts` et écarte les doublons.
- **Modèles** : liste ordonnée dans `GEMINI_MODELS`, par défaut `gemini-flash-latest,gemini-3.6-flash,gemini-3.5-flash`. On essaie le premier et on passe au suivant s'il reste indisponible. `gemini-flash-latest` est celui qui a répondu lors de mes tests.
- **Quotas gratuits** constatés sur mon compte : 5 requêtes par minute et 20 par jour, par modèle. Une file d'attente côté serveur ne lance jamais plus de `GEMINI_RPM` requêtes (5 par défaut) sur une minute glissante, pour toute l'application.
- **Économie de requêtes** : une requête par thème, qui couvre toutes ses catégories en manque, avec 25 questions au plus par requête (au-delà, plusieurs requêtes). Un mix qui touche 6 thèmes coûte donc 6 requêtes, et un nouveau thème 3 (les catégories, puis 2 × 25 questions). Si une réponse contient moins de questions valides que demandé, on garde les valides : le reste du manque sera comblé plus tard.
- **Erreurs** : le palier gratuit est souvent saturé (j'ai eu une 503 au premier essai) et les réponses peuvent prendre une ou deux minutes.
  - 503 ou 500 : nouvel essai après 10 s puis 30 s, puis modèle suivant.
  - 429 sur le quota par minute : attendre le délai indiqué par l'API (`RetryInfo`), ou 60 s, puis réessayer.
  - 429 sur le quota du jour : modèle suivant. Si tous sont épuisés, la tâche s'arrête avec « Quota gratuit du jour atteint : réessaie demain ou utilise le copier-coller. » et le manque reste affiché.
  - 400, 401 ou 403 : arrêt avec « Clé Gemini refusée ou invalide » dans l'interface, et le détail dans les logs serveur (sans la clé).
  - Délai maximal de 3 minutes par requête.
- **Tâches en arrière-plan** : la génération tourne sur le serveur, une tâche à la fois, les autres en file. L'organisateur voit en direct, par Socket.IO, l'avancement par thème et par catégorie : en attente, en cours, nouvel essai (avec le modèle utilisé), prête ou échec. Il peut fermer la fenêtre, la tâche continue. « Arrêter » annule ; « Relancer » ne refait que ce qui manque encore.
- **Sécurité** : lancer une génération est une action d'organisateur (`hostToken`, plus `HOST_CODE` s'il est défini). Le remplissage automatique de fin de partie est déclenché par le serveur lui-même.
- **Interface** : ligne d'aide sous les boutons Gemini : « Gratuit, quota limité chaque jour. Peut prendre quelques minutes. »

## Ce qui change volontairement

1. Plus de PeerJS : temps réel par Socket.IO avec le serveur.
2. Les joueurs ne reçoivent plus jamais les réponses avant la révélation (aujourd'hui toute la série leur est envoyée).
3. La génération automatique passe de Claude (clé Anthropic saisie dans le navigateur) à Gemini (clé uniquement sur le serveur). Le champ de clé, « Oublier la clé » et les textes sur le coût disparaissent.
4. Les séries disparaissent au profit d'une réserve par thème. La question « Est-ce que le thème a déjà été joué ? », la liste des séries jamais jouées et la génération par blocs de 50 sont remplacées par le suivi des questions jouées et la génération du seul manque.
5. L'historique des parties et des questions jouées est commun à tous, en base.
6. L'organisateur peut recharger sa page à tout moment sans perdre la room. L'écran « Récupération de la room » et son bouton disparaissent.
7. Rework graphique (section suivante).

## Rework graphique (version 2)

Direction : garder l'identité du legacy (tableau périodique de cartes, bande d'en-tête, police Archivo, cartes franches) en plus sobre et plus élégant. Fond sombre noir à gris anthracite, l'or comme seule couleur d'accent. Effet recherché : salon de jeu haut de gamme. Pas de néon, pas de style « gaming », pas de flou ni de glassmorphism.

### Tokens (styles/tokens.css)

```css
--bg: #0b0b0d;        /* fond */
--bg-2: #121215;      /* bandes, champs */
--surface: #17171b;   /* cartes, panneaux */
--surface-2: #1f1f24; /* survol, modales */
--line: #2a2a31;      /* filets neutres */
--line-gold: rgba(212,175,55,.35);
--ink: #ece7dc;       /* texte principal, blanc chaud */
--muted: #9b968b;     /* texte secondaire */
--gold: #d4af37;  --gold-light: #f3dc85;  --gold-deep: #9c7a26;
--gold-metal: linear-gradient(135deg,#f6e48a 0%,#d4af37 38%,#a8832a 62%,#f0d57a 100%);
--on-gold: #15130e;   /* texte sur or */
--ok: #4cb886;  --half: #e3a63b;  --ko: #e0646a;
--radius: 10px;
```

### Fond, texture et reflets
- Fond : --bg avec un léger dégradé radial plus clair en haut (#1a1a1f vers --bg), et un grain très fin par-dessus (SVG feTurbulence en data URI, opacité 3 à 4 %, fixe).
- Cartes et panneaux : liseré intérieur clair en haut (inset 0 1px 0 rgba(255,255,255,.05)) et ombre portée douce, pour donner du relief.
- Éléments en or (bouton principal, titre, code de room, liseré d'en-tête, podium) : dégradé --gold-metal. Au survol du bouton principal, un reflet clair traverse une seule fois (600 ms), désactivé si prefers-reduced-motion.

### En-tête
Retour de la bande du legacy, en sombre : fond --bg-2 et liseré bas de 2 px en --gold-metal. Titre « Quiz entre potes » en or métallique (background-clip: text). Code de room et pastilles des joueurs à droite, comme aujourd'hui.

### Grille (tableau périodique)
- Reprends la structure et les proportions des cartes du legacy (façon élément chimique : numéro en coin, contenu central, nom de catégorie). Elles sont plus grandes et plus franches que les cartes fines actuelles.
- Carte face cachée : fond --surface, bord 1 px --line, bande de 4 px en haut dans la couleur de la catégorie, numéro en or. En mode couleurs cachées, pas de bande : tout est neutre.
- Carte qu'on peut choisir : liseré or au survol et léger soulèvement.
- Carte jouée : atténuée (opacité autour de 35 %).
- Carte en cours : liseré or et halo or doux.

### Couleurs des catégories, sur fond sombre
Pierres précieuses lumineuses, bien distinctes de l'or : rubis #b33a4c, saphir #3a6fc0, émeraude #2f9268, améthyste #7d5cc4, pétrole #23909b, cuivre #c06a3a, ardoise #6b7586, prune #9c4485, olive #7f8f3a, corail #cf6a55, sarcelle #2e9e8e, indigo #4a58b8.
Elles servent pour les bandes, les pastilles et la grande carte de la question, jamais pour du texte courant. Quand du texte blanc est posé dessus, vérifie le contraste AA et ajuste la luminosité si besoin. Les couleurs des joueurs forment une seconde palette accordée, un peu plus claire.

### Typographie
- Archivo partout, comme le legacy, via @fontsource-variable/archivo. Plus de serif : retire Fraunces.
- Titres en 700-800, légèrement élargis (axe wdth autour de 112).
- Petits libellés en capitales espacées, en or.
- Texte courant en 400-500.
- Chiffres tabulaires pour les scores, le minuteur et les numéros.

### Composants
- Bouton principal : fond --gold-metal, texte --on-gold, graisse 600.
- Bouton secondaire : transparent, bord 1 px --line-gold, texte --gold ; au survol, fond rgba(212,175,55,.08).
- Champs : fond --bg-2, bord --line ; au focus, bord --gold et halo or.
- Options de QCM : fond --surface, bord --line ; option choisie : bord or et fond rgba(212,175,55,.10).
- Minuteur : barre en --gold-metal, qui passe en --ko pendant les 5 dernières secondes.
- Verdicts : pastilles sur fond teinté sombre (vert, ambre, rouge).
- Classement : 1re place en or, 2e en argent (#c3c7cf), 3e en bronze (#b0794a), sur le rang et le liseré ; le reste en neutre.
- Code de room : grandes lettres en or métallique.
- Modales : fond --surface-2, fin liseré or, ombre profonde, fond derrière assombri.

### Accessibilité
- Contraste AA partout : texte --ink et --muted sur --bg et --surface.
- Focus visible en or.
- Cibles tactiles d'au moins 44 px.
- Animations coupées si prefers-reduced-motion.

## Code attendu

- Modulaire : un composant ou un module = une responsabilité. Pas de fichier de plus de 300 lignes environ. Logique métier pure dans `shared/`, `server/reserve/` et `server/rooms/`, jamais dans les composants Vue.
- Noms en anglais, textes d'interface en français, rassemblés dans un fichier de libellés plutôt qu'éparpillés.
- **Peu de commentaires** : des noms clairs font le travail. Un commentaire seulement pour une règle métier non évidente ou un contournement.
- Pas de code mort, pas de `any` sans raison, ESLint + Prettier configurés, `npm run lint` propre.

## Tests

- **Vitest** :
  - Pour chaque question des 10 seeds, sa propre bonne réponse est notée juste.
  - Des cas limites de correction repris du legacy : accents, articles, fautes de frappe, « 160 millions » avec l'option `mm`, « -44 » avec `alt`, heures-minutes, plages demi-point, règle du signe.
  - Le barème et les bonus, la validation d'import, la répartition du mix.
  - La réserve :
    - seules les cartes choisies et révélées comptent comme jouées ;
    - un mix avec 5 questions de Science jouées donne un manque d'exactement 5 en Science, dans les bonnes catégories, avec les mêmes niveaux et types ;
    - grille complétée avec les questions jouées le moins récemment ;
    - import legacy avec `qz-pq`.
  - La machine à états d'une room : enchaînement complet, fin anticipée pendant une question, reconnexion d'un joueur et de l'organisateur.
  - La génération, contre un faux serveur Gemini : limite par minute, nouveaux essais sur 503 et 429, passage au modèle suivant, quota du jour épuisé, réponse mal formée ou incomplète, arrêt en cours de route, découpage par 25.
- **Playwright** :
  - Un organisateur et deux joueurs (dont un en format téléphone) font une partie Vrai ou faux de 3 questions avec révélation, changement de verdict, fin anticipée, bonus et malus, classement complet.
  - Rechargement de l'organisateur en pleine partie, sans perte.
  - Création d'un nouveau thème par import d'une réponse JSON préparée dans le test.
  - Remplissage automatique de la réserve après la partie, avec un faux serveur Gemini (`GEMINI_BASE_URL`).

  Aucun test n'appelle le vrai Gemini.

## Déploiement

1. **Scripts npm** : `dev` (client et serveur en parallèle, proxy Vite vers le serveur, `--host` pour pouvoir tester depuis un téléphone du réseau local), `build` (client dans `dist/client`, serveur dans `dist/server`), `start`, `test`, `test:e2e`, `lint`, `seed:extract`.
2. **GitHub Actions** :
   - à chaque push sur `dev` : installation, lint, tests et build, sans déploiement ;
   - à chaque push sur `master` : la même chose, puis publication dans la branche `prod` (créée par le workflow si elle n'existe pas) de `start.js`, `dist/`, `data/seed/`, `package.json` (sans `devDependencies`, pour que le `npm install` de Pterodactyl reste léger) et `package-lock.json`.

   Personne ne touche `prod` à la main. Pterodactyl suit `prod`.
3. **`.env.example`** : `GEMINI_API_KEY=`, `GEMINI_MODELS=gemini-flash-latest,gemini-3.6-flash,gemini-3.5-flash`, `GEMINI_RPM=5`, `HOST_CODE=`, `DB_PATH=./data/quiz.db`, `PORT=3080`. `.env` est dans `.gitignore`.
4. **`DEPLOY.md`**, court, pour moi, en français :
   - développer et tester en local (`npm run dev`, plusieurs fenêtres de navigateur pour simuler des joueurs, téléphone sur le réseau local) ;
   - fusionner `dev` dans `master` pour mettre en production ;
   - créer le serveur dans Pterodactyl (egg Node, image Node 24, dépôt et branche `prod`, AUTO UPDATE, MAIN FILE `start.js`, allocation de port) ;
   - déposer le `.env` avec la clé Gemini ;
   - régler la ligne « Quiz prêt » dans l'egg ;
   - ouvrir le port dans `ufw` et dans la Bbox ;
   - faire une sauvegarde ;
   - importer les données de l'ancien site ;
   - pour chaque mise à jour : `dev` → tests en local → fusion dans `master` → redémarrage du serveur dans Pterodactyl.

## Étapes

1. Squelette du projet, outils (TypeScript, Vite, Vitest, ESLint), `start.js`, page vide servie par Fastify, workflow GitHub Actions de `dev` (tests seulement).
2. `shared/` : port de la correction, du barème, de la validation et des consignes, avec leurs tests.
3. Extraction des seeds, base SQLite, migrations, repositories, seed au démarrage, réserve par thème (tirage, questions jouées, calcul du manque), routes thèmes, réserve, import et export.
4. Rooms côté serveur : machine à états, protocole Socket.IO typé, minuteur, persistance, reconnexion, décompte des questions jouées, tests.
5. Client : écrans et composants, avec le nouveau style.
6. Nouveaux thèmes et remplissage de la réserve : copier-coller, génération Gemini (file d'attente, reprises, tâches suivies en direct, remplissage automatique de fin de partie), suppression de thème. Je teste moi-même une vraie génération avec ma clé à la fin de cette étape.
7. Test Playwright de bout en bout, finitions visuelles et accessibilité.
8. Déploiement : workflow de `master` vers `prod`, `.env.example`, `DEPLOY.md`.
