# Déploiement

Ce guide sera complété à l'étape 8 : Pterodactyl, `.env`, sauvegardes, import des données de l'ancien site, mises à jour.

## Tester en local avec plusieurs joueurs

1. `npm run dev`, puis ouvre l'adresse affichée par Vite (http://localhost:5173).
2. Organisateur : une fenêtre normale. Crée la room.
3. Joueurs : le même navigateur garde le même identifiant de joueur dans toutes ses fenêtres normales. Pour chaque joueur, ouvre donc un **profil de navigateur différent** ou une **fenêtre de navigation privée d'un autre navigateur** (par exemple une fenêtre privée de Chrome et une de Firefox), et rejoins avec le code ou le lien d'invitation.
4. Pour voir le format téléphone sur ordinateur : outils de développement (F12), mode appareil (Ctrl+Maj+M).
5. Avec un vrai téléphone sur le même Wi-Fi : sous WSL2, il faut le mode réseau `mirrored` (fichier `%UserProfile%\.wslconfig`, section `[wsl2]`, ligne `networkingMode=mirrored`, puis `wsl --shutdown`) et autoriser le port 5173 dans le pare-feu Windows. Ouvre ensuite `http://<adresse IP du PC>:5173` sur le téléphone.

Pour refaire les captures de tous les écrans (dossier `screenshots/`, hors Git) : `npm run screenshots`. Le script lance son propre serveur sur une base temporaire et simule un organisateur et trois joueurs.

Tests de bout en bout : `npm run test:e2e`. Il construit le site, puis Playwright lance son propre serveur (port 3195, réglable avec `E2E_PORT`) sur une base temporaire, avec un faux Gemini local : ta base et ton quota ne sont jamais touchés. Il joue une partie complète à trois, recharge l'organisateur en pleine partie, crée un thème par copier-coller, vérifie le remplissage de fin de partie et contrôle chaque écran à 390 px de large (débordement, cibles tactiles de 44 px, accessibilité). En cas d'échec, `npx playwright show-report` montre les captures et la trace. La première fois sur une machine : `npx playwright install chromium`.

## Génération automatique avec Gemini, en local

Le serveur lit le fichier `.env` à la racine (hors Git). Pour activer Gemini, il faut les deux lignes :

```
GEMINI_API_KEY=ta-clé
HOST_CODE=un-code-à-toi
```

Sans `HOST_CODE`, les boutons Gemini restent désactivés et le remplissage automatique de fin de partie ne se lance pas. Réglages facultatifs : `GEMINI_MODELS` (modèles essayés dans l'ordre, par défaut `gemini-flash-latest,gemini-3.6-flash,gemini-3.5-flash`) et `GEMINI_RPM` (requêtes par minute pour tout le serveur, 5 par défaut). La clé reste sur le serveur : elle n'est jamais envoyée au navigateur ni écrite dans les logs.

## Contrôler les questions écrites par Gemini

`npm run review:generated` affiche en entier les 10 dernières questions générées : thème, catégorie, niveau, type, énoncé, options, bonne réponse, tolérance et explication. Pour en voir plus : `npm run review:generated -- 30`. La base est ouverte en lecture seule, donc tu peux le lancer pendant que le serveur tourne. Il lit la base indiquée par `DB_PATH` dans `.env`, sinon `data/quiz.db`.

## Pour plus tard : derrière un reverse proxy HTTPS

Le serveur limite certaines actions par adresse IP : la création de rooms (10 par minute), l'import (5 par minute), l'ajout de thèmes ou de questions et le lancement d'une génération (10 par minute). Derrière un reverse proxy, toutes les requêtes semblent venir de l'adresse du proxy, et la limite s'appliquerait à tout le monde à la fois. Il faudra alors activer `trustProxy` dans Fastify, et lire l'en-tête `X-Forwarded-For` pour Socket.IO, afin que la limite utilise la vraie adresse de chaque client.
