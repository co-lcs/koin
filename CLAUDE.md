# Koin — contexte pour Claude

Application web de budget personnel et de couple (PWA), auto-hébergée. Dépôt **public** : n'y mettre aucun secret ni détail d'infrastructure privée (IP, topologie, identifiants). Ces détails vivent dans `CLAUDE.local.md` (ignoré par Git).

## Méthode de travail

- Développement par petits incréments ordonnés, une branche `feat/inc-N-...` et une PR par incrément.
- Pour chaque incrément : annoncer, implémenter, tester, expliquer comment vérifier, attendre le feu vert.
- Aucune hypothèse silencieuse : en cas de doute, demander.
- Tenir ce fichier et `docs/adr/` à jour à chaque incrément.

## Stack

SvelteKit 3 (TypeScript, adapter-node), PostgreSQL 17, Drizzle ORM, Zod, Vitest, Playwright, pnpm.

## Commandes

- `pnpm dev` / `pnpm build`
- `pnpm lint` (Prettier + ESLint), `pnpm check` (svelte-check), `pnpm test`, `pnpm test:e2e`
- `pnpm db:generate` après toute modification de `src/lib/server/db/schema.ts` ; ne jamais éditer une migration déjà commitée
- `docker compose up -d` : app + base

## Conventions

- Code, commits (Conventional Commits) et messages de CI en anglais ; README, ADR et interface en français.
- Alias d'import : `#lib/...` avec extension `.js` explicite (SvelteKit 3). Variables d'environnement via `src/env.ts` et `$app/env/private`.
- Montants stockés en **centimes entiers**, jamais en flottants.
- Interface en français uniquement.
- Identité Git de ce dépôt : `co-lcs` avec l'adresse `noreply` GitHub (dépôt public).

## Règles de sécurité

- Aucun secret commité ; `.env` est ignoré, `.env.example` ne contient que des valeurs factices.
- Toute requête sur des données est filtrée par l'utilisateur authentifié (appartenance aux comptes). Cloisonnement total entre utilisateurs, sauf comptes explicitement partagés.
- Logs sans données sensibles (pas de montants, libellés, mots de passe, jetons).
- Validation des entrées avec Zod côté serveur, toujours.
- Dépendances : scripts d'installation refusés par défaut (pnpm) ; toute autorisation est justifiée.

## Décisions

Voir `docs/adr/`. Résumé : SvelteKit + PostgreSQL + Drizzle ; auth maison (Argon2id, TOTP, passkeys, sessions) ; hors ligne en ajout uniquement ; pas de Cloudflare Access devant l'app ; données en clair en base (pas de chiffrement de bout en bout).

## Authentification (incrément 1)

- Détails et raisons : `docs/adr/0003-authentification.md`. Code : `src/lib/server/auth/` (briques pures testées : `totp`, `password`, `crypto`, `rate-limit`, `backup-codes` ; logique : `service`, `session`, `admin`).
- Garde de routes dans `src/hooks.server.ts` : tout est protégé sauf `/login`, `/invite/*`, `/reset/*`, `/healthz`. `/admin/*` est réservé aux admins. Un utilisateur sans 2FA configuré (et non dispensé) est redirigé vers `/setup-2fa`.
- Variables : `AUTH_ENCRYPTION_KEY` (obligatoire), `ORIGIN` (HTTPS en production, sinon le cookie n'est pas `Secure`), `TRUSTED_PROXIES`.
- Piège connu : après une action de formulaire, `load` se réexécute avec `locals.user` chargé _avant_ l'action. Ne jamais déduire un état à écrire en base de `locals` seul (c'est ce qui avait fait écraser le secret TOTP).
- Ne jamais renvoyer une ligne `users` brute à une page : sélectionner les colonnes nécessaires (les hachages ne doivent pas sortir du serveur).
- Premier admin : `scripts/create-admin.mjs` (autonome, tourne dans l'image). Garder son format de jeton synchronisé avec `tokens.ts`.
- Les tests e2e (Playwright) ont besoin de PostgreSQL et de `DATABASE_URL`. Sans les bibliothèques système du navigateur, les lancer dans l'image `mcr.microsoft.com/playwright:v<version Playwright>-noble` (installer pnpm dedans, elle n'a pas corepack).
- Les pages d'authentification et d'administration gardent un style provisoire (`src/routes/layout.css`, variables héritées des jetons) ; leur restyle viendra plus tard.

## Interface (incrément 2a)

- Direction visuelle « Argile » : jetons et 4 thèmes (`galet`, `ardoise`, `nuit`, `sepia`) dans `src/lib/styles/`, icônes dans `static/icons.svg` (sprite, `<Icon name="n-home" />`). Aucune couleur codée en dur : toujours les variables CSS.
- Thème par utilisateur : colonne `users.theme` (null = suit le système), posée côté serveur sur `<html data-theme>` par `hooks.server.ts` (`%theme%` dans `app.html`), choisie dans `/account`.
- Composants dans `src/lib/components/` : `Amount`, `Icon`, `Button`, `Field`, `Segmented`, `Sheet` (`<dialog>` natif), `SyncStatus`, `BottomNav` (bouton « + » central), `SideNav` (≥ 900 px). Format des montants : `src/lib/format.ts` (centimes entiers, « − » typographique).
- Piège : les données du layout (`data.user`) ne sont pas rechargées par une navigation côté client après une action ; un lien qui suit un changement d'état de l'utilisateur (ex. fin de la configuration 2FA) doit recharger la page (`data-sveltekit-reload`).
- Pages `/enveloppes`, `/graphes`, `/comptes`, `/ajouter` : espaces réservés jusqu'aux incréments suivants.

## Comptes et transactions (incrément 2b)

- Modèle et raisons : `docs/adr/0007-comptes-et-transactions.md`. Code : `src/lib/server/accounts/` (`service` : toutes les requêtes, filtrées par appartenance ; `validation` : Zod, montants saisis « 12,50 » convertis en centimes).
- Ne jamais interroger `accounts` ou `transactions` hors de `src/lib/server/accounts/`. Dans les sous-requêtes SQL brutes, qualifier les colonnes à la main (`"accounts"."id"`) : Drizzle omet le nom de table dans un `select` simple, et `id` désigne alors la colonne de la table interne (le solde sortait faux).
- Pages : `/` (patrimoine, carrousel de comptes, dernières opérations), `/comptes`, `/comptes/nouveau`, `/comptes/[id]`, `/ajouter` (pavé numérique, `src/lib/keypad.ts`), `/operations/[id]` (modifier, supprimer). Les formulaires fonctionnent par POST classique ; l'identifiant de l'opération est généré à l'hydratation.
- Tests e2e qui créent des utilisateurs : utiliser des noms affichés uniques par exécution (la base de test peut contenir ceux des exécutions précédentes).

## Sauvegarde (incrément 2c)

- Conteneur `backup` (`backup/`, scripts `backup.sh`, `restore.sh`, `loop.sh`) : dump quotidien chiffré dans `data/backups/`. Procédure et clés à conserver hors serveur : `docs/sauvegarde.md`, raisons : `docs/adr/0008-sauvegarde.md`.
- Variables : `BACKUP_PASSPHRASE` (obligatoire, 20 caractères minimum ; `docker compose` refuse de démarrer sans), `BACKUP_HOUR_UTC`, `BACKUP_KEEP_DAYS`.
- Le dossier `backup/` doit se trouver à côté de `compose.yaml` sur le serveur (l'image se construit localement).
- Test manuel après modification des scripts : construire l'image, faire un dump d'une base de développement, le restaurer dans une base neuve et comparer les comptages.

## Catégories (incrément 3a)

- Modèle et raisons : `docs/adr/0009-categories.md`. Code : `src/lib/server/categories/` (`service` : toutes les requêtes sur `categories`, visibilité portée par la catégorie principale via `category_members`).
- Ne jamais envoyer à une page l'identifiant ni le nom d'une catégorie que l'utilisateur ne voit pas : le formulaire de modification envoie `keep` à la place.
- Aides communes aux tests e2e : `e2e/helpers.ts`.

## Tags (incrément 3b)

- Modèle et raisons : `docs/adr/0010-tags.md`. Colonne `transactions.tags`, normalisation commune au serveur et à l'interface dans `src/lib/tags.ts`, saisie `TagInput`.
- Les formulaires d'opération doivent passer `['tags']` à `formToObject`, sinon seul le premier tag est lu.

## Récurrences (incrément 3c)

- Modèle et raisons : `docs/adr/0011-recurrences.md`. Code : `src/lib/server/accounts/recurrences.ts`, calcul des dates (pur, testé) dans `src/lib/recurrence.ts`.
- `generateDue()` tourne au démarrage, toutes les heures et après chaque création ou modification. Ses journaux ne contiennent que l'identifiant et le code d'erreur : une erreur Drizzle reprend les paramètres de la requête (montants, notes).

## Budget par enveloppes (incrément 4)

- Modèle et raisons : `docs/adr/0012-enveloppes.md`. Code : `src/lib/server/budget/`, calculs purs et testés dans `src/lib/budget.ts`, totaux dépensés dans `src/lib/server/accounts/spending.ts`.
- `spending.ts` ne doit renvoyer que des totaux : ils incluent des opérations que l'utilisateur n'a pas le droit de voir.
- Un virement ne porte qu'une catégorie de type `savings` (vérifié par `canAssign`, pas par une contrainte en base).

## Dépenses partagées (incrément 5)

- Modèle et raisons : `docs/adr/0013-depenses-partagees.md`. Calculs purs et testés dans `src/lib/shares.ts`, code serveur dans `src/lib/server/accounts/shares.ts` (`writeShares`, `listDebts`), remboursement dans `service.ts` (`createSettlement`), page `/rembourser`.
- Toute création ou modification d'une dépense, y compris par une récurrence, doit passer par `writeShares` : sans lui, la dette et les enveloppes ne voient pas la répartition.
- `shares.ts` et `spending.ts` ne renvoient que des totaux : ils incluent des opérations que l'utilisateur n'a pas le droit de voir.
- Le type `settlement` n'est pas dans `FORM_KINDS` (`validation.ts`) : il a son propre formulaire et ne se modifie pas.
- Tests e2e : deux comptes de test ne doivent pas partager de nom affiché (l'adresse en découle). Attendre `networkidle` avant de cocher une case liée à un état (`bind:group`), sinon l'hydratation la décoche.

## Graphes et export (incrément 6)

- Modèle et raisons : `docs/adr/0014-graphes-et-export.md`. Page `/graphes`, composants dans `src/lib/components/charts/` (LayerChart, `Sankey` s'importe depuis `layerchart/graph`), thème dans `src/lib/styles/charts.css`, calculs purs testés dans `src/lib/reports.ts` et `src/lib/csv.ts`.
- Requêtes : `src/lib/server/accounts/reports.ts` et `export.ts` (comme `spending.ts` : totaux seulement, jamais une catégorie invisible nommée). Prévu vs réel : `budgetSeries` dans `src/lib/server/budget/service.ts`.
- `GET /export` produit un CSV pour tableur français ; toute cellule de texte saisie par un utilisateur doit passer par `csvCell` (protection contre l'injection de formules). Seuls les montants formatés par le code utilisent `raw()`.
- `layerchart` est figé sur une version assez ancienne pour passer la règle d'âge minimum de pnpm : ne pas ajouter d'exclusion `minimumReleaseAgeExclude` pour la mettre à jour, attendre.
- Axe du temps d'un graphe : utiliser des positions (0…n-1) avec des libellés de mois, pas une échelle de temps (décalage de fuseau).

## PWA hors ligne (incrément 7a)

- Modèle et raisons : `docs/adr/0015-pwa-hors-ligne.md`. Service worker dans `src/service-worker/` (son propre `tsconfig.json`, exclu du principal ; `pnpm check` le vérifie avec `tsc`). Logique pure et testée dans `src/lib/offline/` (`cache-policy`, `sync`), file IndexedDB dans `outbox.ts`, envoi dans `send.ts`, état partagé dans `state.svelte.ts`.
- SvelteKit 3 n'a plus `$service-worker` : les fichiers viennent de `$app/manifest` et `self` de `$app/service-worker`.
- Ajouter une page lisible hors ligne = l'ajouter à la liste blanche de `cache-policy.ts` (et à ses tests). Par défaut rien n'est gardé : les pages portent des données financières.
- Une saisie hors ligne est envoyée par l'action de `/ajouter` elle-même. Une action refusée répond en **HTTP 400 avec un corps JSON** : lire le corps quel que soit le statut. Tout champ ajouté au formulaire d'ajout est repris tel quel par la file.
- La file IndexedDB survit à la déconnexion : tout élément porte `userId`, et seuls ceux de l'utilisateur connecté sont affichés ou envoyés (`forUser`). Ne jamais lire la file sans ce filtre.
- Icônes : `node scripts/make-icons.mjs` (les PNG de `static/icons/` sont versionnés). Les tests e2e hors ligne utilisent `context.setOffline` et un build de production (le worker n'existe pas en `dev`).

## Passkeys (incrément 7b)

- Modèle et raisons : `docs/adr/0016-passkeys.md`. Code : `src/lib/server/auth/passkeys.ts` (tables `passkeys`, `webauthn_challenges`), helpers purs testés dans `src/lib/passkey.ts`, côté navigateur `src/lib/passkey-client.ts`. Bibliothèque : `@simplewebauthn`.
- Endpoints JSON : `/login/passkey/{options,verify}` (publics, listés dans `PUBLIC_PREFIXES`) et `/account/passkeys/{options,verify}`. Ils vérifient eux-mêmes l'en-tête `Origin` (`fromOurOrigin`) : le contrôle CSRF de SvelteKit ne couvre que les formulaires.
- Une connexion par passkey crée une session complète (pas de TOTP) mais le garde `/setup-2fa` reste inchangé : mot de passe + TOTP est le parcours de secours et doit exister.
- `rpID` dérive de `ORIGIN` : changer de domaine invalide toutes les passkeys.
- Une connexion par passkey doit vider le cache du service worker comme `/login` : `endsSession` connaît `/login/passkey/verify`.
- Ne jamais renvoyer `credential_id` ni `public_key` à une page (`listPasskeys` ne sélectionne que le nom et les dates).
- Tests e2e : authentificateur virtuel Chromium (CDP `WebAuthn`), voir `e2e/passkeys.test.ts` et `e2e/passkeys-admin.test.ts` (désactivation et réinitialisation par l'admin).
- Tests e2e TOTP : ne jamais recalculer un code « du pas suivant » pour un rejeu, la frontière de 30 s peut être franchie ; réutiliser le code déjà envoyé.

## Notifications push (incrément 7c)

- Modèle et raisons : `docs/adr/0017-notifications.md`. Code serveur : `src/lib/server/notifications/` (`service` : appareils, préférences, envoi ; `triggers` : qui est prévenu de quoi), pur et testé dans `src/lib/push.ts`, navigateur dans `src/lib/push-client.ts`, réception dans le service worker.
- Facultatif : sans `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (`node scripts/make-vapid-keys.mjs`), la section « Notifications » est masquée et rien n'est envoyé.
- Les services d'accès aux opérations n'importent pas les notifications : ils annoncent (`emitTransactionSaved`, `src/lib/server/events.ts`) et `triggers.ts` écoute. Tout nouveau chemin qui crée une opération doit émettre l'événement, après la validation de la transaction.
- **SSRF** : le serveur écrit à l'adresse donnée par le navigateur. `isAllowedEndpoint` n'accepte que les services de push connus ; ne jamais l'élargir. `PUSH_EXTRA_HOSTS` sert aux tests seulement.
- Une notification ne cite que ce que son destinataire voit : dépense partagée = auteur, montant, note (jamais catégorie ni compte) ; enveloppe = ses membres. Ne jamais journaliser l'adresse d'abonnement (droit d'envoi) ni le contenu.
- `web-push` 4 écrit toujours en TLS et exige un sujet VAPID en https (`vapidSubject`). Ses types viennent de `@types/web-push`.
- Tests e2e : `e2e/notifications.test.ts` (un faux service de push en https, certificat autosigné créé par `playwright.config.ts` avec `openssl`). Le gestionnaire `push` du service worker n'a pas de test e2e (permission de notification refusée en navigateur de test) : sa logique est dans `parsePayload`, testée en unitaire.
- Déconnexion : le service worker supprime l'abonnement du navigateur ; la ligne côté serveur disparaît à l'envoi suivant (réponse 410).

## Feuille de route

3. 3a catégories (fait), 3b tags (fait), 3c récurrences (fait).
4. Budget par enveloppes (fait).
5. Dépenses partagées (« qui doit quoi », remboursements) (fait).
6. Graphes et export CSV (fait).
7. PWA : 7a hors ligne et installation (fait), 7b passkeys (fait), 7c notifications (fait).

L'ordre de 4 à 6 suit le README et reste à confirmer avant chaque incrément.

## État

Tous les incréments de la feuille de route (0 à 7c) sont terminés et fusionnés dans `main`. Migrations jusqu'à `0010`. Design « Argile » ; les pages d'authentification et d'administration gardent encore leur style provisoire (restyle prévu en 8b).

Incrément 8 : 8a dette de tests (e2e passkey pour utilisateur désactivé et réinitialisation par l'admin, test de rejeu TOTP rendu déterministe), 8b restyle des pages d'authentification et d'administration.

Reste ouvert : copie hors site de la sauvegarde, inclusion du conteneur de sauvegarde dans la sauvegarde de l'hôte, surveillance et procédure de mise à jour, pistes fonctionnelles (import CSV, invitations par email, file de réessai push, alerte de solde bas). Pas d'e2e du gestionnaire `push` du service worker (voir ADR 0017).
