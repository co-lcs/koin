# ADR 0002 — Base de données : PostgreSQL

**Statut :** accepté

**Décision.** PostgreSQL 17 en conteneur à côté de l'application, données sur bind mount.

**Alternatives écartées.** SQLite : plus simple (un fichier, sauvegarde triviale) et suffisant pour la charge, mais PostgreSQL apporte des contraintes et des transactions concurrentes plus robustes pour des données financières, la possibilité d'isolation par règles de base (RLS) et une montée en compétence voulue.

**Conséquences.** Migrations Drizzle appliquées au démarrage (instance unique). Sauvegardes par dump SQL chiffré en plus du snapshot de conteneur.
