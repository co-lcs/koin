# ADR 0006 — Données : centimes et confidentialité

**Statut :** accepté

**Décisions.**

- Montants en centimes entiers (jamais de flottants). Euro uniquement.
- Données en clair en base ; confidentialité assurée par le chiffrement du disque et des sauvegardes. L'administrateur du serveur peut techniquement lire les données ; le cloisonnement entre utilisateurs est applicatif.

**Alternative écartée.** Chiffrement de bout en bout : empêcherait les calculs côté serveur (graphes, alertes, notifications) et complexifierait fortement l'application.
