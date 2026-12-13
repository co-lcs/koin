# ADR 0013 — Dépenses partagées

**Statut :** accepté (incrément 5)

**Décisions.**

- Une dépense d'un compte à plusieurs membres peut être répartie : elle a un payeur (`transactions.paid_by`) et une part par personne (`transaction_shares`, en centimes, somme = montant). Les répartitions possibles à la saisie : parts égales (les centimes en trop vont aux premiers), pourcentages (méthode du plus fort reste), montants. Seules les parts sont stockées, jamais le mode : à la modification, on retrouve « parts égales » si elles le sont, sinon « montants ».
- Par défaut, sur un compte partagé, une nouvelle dépense est payée par son auteur et partagée à parts égales entre tous les membres. « Pas partagée » la laisse hors du calcul. Les opérations existantes et celles que génèrent les récurrences n'ont pas de parts : elles ne créent aucune dette.
- Le « qui doit quoi » est calculé à la lecture, par compte, jamais stocké : payé − dû + remboursements faits − remboursements reçus. Une suggestion de règlement (le plus gros débiteur paie le plus gros créancier) en tire le minimum de paiements.
- Un remboursement (`settlements`) est un enregistrement à part : ni dépense ni revenu, il ne touche ni les soldes de comptes ni les enveloppes. L'argent réel passe par un virement si l'utilisateur le souhaite. N'importe quel membre peut enregistrer ou annuler un remboursement entre deux membres.
- Une dépense reste comptée en entier dans les enveloppes et les graphes, qu'elle soit partagée ou non : c'est ce que le compte a dépensé. Ajuster ces totaux à la part de chacun pourra venir plus tard.
- Cloisonnement : le serveur vérifie que payeur et participants sont membres du compte (`normaliseSplit`) ; la page d'un compte partagé et ses remboursements répondent « introuvable » à un non-membre.
- Un membre retiré d'un compte garde ses parts et remboursements passés : il figure dans le calcul tant que son solde n'est pas nul (« Ancien membre » s'il n'est plus visible).

**Alternatives écartées.** Une clé de répartition fixe par compte (trop rigide). Un solde global par paire d'utilisateurs (mélange des comptes aux membres différents). Rattacher un remboursement à un virement (couple deux notions).
