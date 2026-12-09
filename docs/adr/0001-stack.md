# ADR 0001 — Stack : SvelteKit, TypeScript, Drizzle

**Statut :** accepté

**Contexte.** PWA avec saisie hors ligne : le client et le serveur partagent des types et des règles de validation. L'auteur veut aussi découvrir une nouvelle technologie.

**Décision.** TypeScript de bout en bout, SvelteKit (adapter Node), Drizzle ORM, Zod pour la validation partagée.

**Alternatives écartées.** Next.js (déjà connu, pas d'envie d'exploration) ; FastAPI + front séparé (deux langages, modèles dupliqués) ; Prisma (plus lourd, plus éloigné du SQL).

**Conséquences.** SvelteKit 3 change plusieurs API (alias `#lib`, `$app/env/private`, hooks dans `@sveltejs/kit/hooks`) : se référer aux types installés, pas à d'anciennes documentations.
