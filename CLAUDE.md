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

## État

Incrément 0 (fondations) en cours. Prochain : incrément 1 (authentification). Une étape de design visuel (plusieurs directions en démos) précède l'interface de l'incrément 2.
