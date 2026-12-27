# Koin

Application web de gestion de budget personnel et de couple, auto-hébergée. Pensée pour être utilisée au quotidien sur téléphone (PWA, saisie hors ligne) et sur ordinateur (analyse).

> Projet en construction, développé par petits incréments. État courant : comptes, transactions, budget par enveloppes, dépenses partagées, graphes, export CSV et PWA hors ligne (incrément 7a), passkeys (7b), notifications (7c).

## Fonctionnalités visées

- Comptes (courant, livret, espèces, carte, investissement, compte partagé) et transactions saisies à la main
- Catégories à deux niveaux, tags, récurrences automatiques
- Budget par enveloppes mensuelles (hybride : allocation des revenus, remise à zéro mensuelle, historique des écarts)
- Comptes et dépenses partagés, calcul « qui doit quoi », remboursements
- Graphes (patrimoine, catégories, prévu vs réel, Sankey), export CSV
- PWA : saisie hors ligne avec synchronisation, notifications push

## Stack

SvelteKit (TypeScript, adapter Node), PostgreSQL, Drizzle ORM, Zod, Vitest, Playwright. Voir [docs/adr](docs/adr).

## Développement

Prérequis : Node 22+, pnpm (via `corepack enable`), Docker.

```bash
cp .env.example .env          # puis remplacer les mots de passe
pnpm install
docker compose up -d db       # PostgreSQL seul (ajouter un mapping de port pour un accès local)
pnpm dev
```

| Commande               | Rôle                                                     |
| ---------------------- | -------------------------------------------------------- |
| `pnpm lint`            | Prettier + ESLint                                        |
| `pnpm check`           | Types (`svelte-check`)                                   |
| `pnpm test`            | Tests unitaires (Vitest)                                 |
| `pnpm test:e2e`        | Tests de bout en bout (Playwright, nécessite PostgreSQL) |
| `pnpm db:generate`     | Génère une migration Drizzle depuis le schéma            |
| `docker compose up -d` | Lance l'application complète (app + base)                |

Les migrations sont appliquées automatiquement au démarrage de l'application.

Variables obligatoires dans `.env` : voir `.env.example` (dont `AUTH_ENCRYPTION_KEY`, générée avec `openssl rand -base64 32`).

### Créer le premier administrateur

L'accès se fait sur invitation. Le premier compte se crée en ligne de commande, et la commande affiche un lien à usage unique :

```bash
docker compose exec app node scripts/create-admin.mjs --email vous@example.org --name "Votre nom"
```

## Déploiement

L'image est construite par la CI et publiée sur `ghcr.io/co-lcs/koin`. Sur le serveur : un dossier avec `compose.yaml` et un `.env` en `chmod 600`, puis `docker compose pull && docker compose up -d`.

## Sécurité

Aucun secret n'est versionné. Voir [SECURITY.md](SECURITY.md) pour signaler une vulnérabilité.

## Licence

MIT, voir [LICENSE](LICENSE).
