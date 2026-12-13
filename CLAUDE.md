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
- Pages `/enveloppes`, `/graphes`, `/comptes`, `/ajouter` : espaces réservés jusqu'aux incréments suivants (depuis, seul `/graphes` le reste).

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

## Graphes (incrément 6b)

- Page `/graphes` : patrimoine sur 12 mois (aire SVG) et dépenses du mois par catégorie principale (barres), navigation par mois (`?mois=`, jamais dans le futur). Graphes dessinés à la main en SVG/CSS sur les jetons du thème, sans ECharts : pas de dépendance ajoutée, CSP inchangée. Géométrie pure et testée dans `src/lib/charts.ts`.
- Requêtes dans `src/lib/server/accounts/stats.ts` : seulement les comptes de l'utilisateur ; le patrimoine exclut les comptes archivés comme l'accueil ; une catégorie privée d'un autre membre est regroupée en « Autre catégorie ».
- Vue annuelle par enveloppe (`EnvelopeYearChart`, `getYear` dans `budget/service.ts`) : barre = dépensé, point = prévu, hachures au-dessus du prévu (jamais pour l'épargne). « Dépassent souvent » = au moins 4 mois dépassés sur les 11 clos (`overMonths`, `OFTEN_OVER_MIN`).
- Prévu et réel du mois (`PlannedVsActual`, lit la dernière ligne de `getYear`) et Sankey du mois (`SankeyChart`, mise en page pure dans `src/lib/sankey.ts`, données `monthFlows` : revenus → dépenses, épargne = virements portant une catégorie d'épargne, « Reste » ou « Solde antérieur » pour équilibrer les deux côtés). Chaque revenu alimente chaque sortie au prorata : le diagramme ne dit pas quel revenu a payé quoi.
- Le design Argile est couvert pour les graphes.

## Feuille de route

3. 3a catégories (fait), 3b tags (fait), 3c récurrences (fait).
4. Budget par enveloppes (fait).
5. Dépenses partagées (« qui doit quoi », remboursements).
6. Graphes et export CSV.
7. PWA : hors ligne, passkeys, notifications.

L'ordre de 4 à 6 suit le README et reste à confirmer avant chaque incrément.

## État

Incréments 0 (fondations) et 1 (authentification) terminés, déployés et exposés en HTTPS via le tunnel Cloudflare. Design « Argile » choisi (dossier `koin-design`, hors dépôt). Incrément 2 en trois PR : 2a socle d'interface (fait), 2b comptes et transactions (fait), 2c dump SQL chiffré quotidien (fait).

À traiter avant ou pendant l'incrément 2 : passer en revue les PR Dependabot, inclure le conteneur dans la sauvegarde nocturne de l'hôte (elle couvre `data/backups/`), copie hors site (reportée).
