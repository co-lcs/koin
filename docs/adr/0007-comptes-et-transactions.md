# ADR 0007 — Comptes et transactions

**Statut :** accepté (incrément 2b)

**Décisions.**

- Un compte a un propriétaire et une liste de membres (`account_members`). « Commun » n'est pas un type : c'est un compte qui a plusieurs membres. Tout membre saisit, modifie et supprime des opérations (pour un virement, il faut être membre des deux comptes ; un membre d'un seul côté le voit sans pouvoir y toucher) ; seul le propriétaire modifie, partage ou archive le compte. Le partage est possible avec tout utilisateur actif de l'instance.
- Le solde n'est jamais stocké : solde initial + revenus − dépenses − virements sortants + virements entrants, calculé à la lecture. Rien à resynchroniser, une opération supprimée ou corrigée est prise en compte sans autre écriture.
- Une opération a un montant strictement positif en centimes ; le sens vient de son type (dépense, revenu, virement). Un virement est une seule ligne avec un compte de destination (contraintes en base : destination présente si et seulement si virement, différente de la source).
- L'identifiant d'une opération peut être fourni par le client (UUID) : un renvoi par son auteur ne crée pas de doublon. Prépare la saisie hors ligne (ADR 0004).
- Un compte archivé disparaît de l'accueil et de la saisie, ses opérations sont conservées. Les comptes ne se suppriment pas depuis l'interface.
- Cloisonnement : toute requête passe par l'appartenance à `account_members` (`src/lib/server/accounts/service.ts`). Un compte inconnu ou non partagé répond comme un compte inexistant (404 / « Compte introuvable »).
- Les utilisateurs ne sont jamais supprimés (désactivés), d'où `ON DELETE RESTRICT` sur le propriétaire et l'auteur.

**Alternatives écartées.** Deux lignes par virement (risque d'incohérence). Solde stocké et mis à jour par déclencheurs (dérive possible). Type de compte « joint » (redondant avec les membres).
