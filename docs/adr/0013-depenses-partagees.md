# ADR 0013 — Dépenses partagées et remboursements

**Statut :** accepté (incrément 5)

**Décisions.**

- Un compte à plusieurs membres a une répartition : `account_members.share_percent`, des pourcentages entiers dont la somme fait 100, fixés à la main par le propriétaire dans le formulaire du compte. Aucune valeur = parts égales. Les revenus de chacun ne sont pas lus : une proportion calculée varierait d'un mois à l'autre et dépendrait de la qualité de la saisie.
- Le payeur d'une dépense est son auteur (`created_by`). À l'enregistrement, la part de chaque membre est figée dans `transaction_shares` (somme des parts = montant, reste attribué aux plus grandes parties fractionnaires, voir `src/lib/shares.ts`). Modifier les pourcentages du compte ne réécrit donc pas l'historique ; modifier l'opération recalcule ses parts avec les pourcentages du moment.
- Une dépense « pour moi seul(e) » (`split = solo`) n'a aucune ligne de parts. Seules les dépenses sont réparties, pas les revenus ni les virements. Les récurrences portent le même choix (`recurrences.solo`) et figent leurs parts à chaque occurrence.
- **Remboursement = nouveau type `settlement`**, pas un virement. Un virement exige d'être membre des deux comptes (ADR 0007), alors qu'on rembourse justement vers un compte que l'on ne voit pas. Un remboursement ne touche qu'un compte du payeur (sortie d'argent), désigne le membre remboursé (`counterparty_id`), n'a ni catégorie ni tag, n'entre dans aucune enveloppe et ne se modifie pas (il se supprime et se refait). Le compte de l'autre personne n'est jamais modifié : elle saisit elle-même l'entrée si elle le souhaite.
- « Qui doit quoi » se calcule à la lecture, jamais stocké : pour chaque autre membre, parts dues − parts avancées ± remboursements, tous comptes partagés confondus (`listDebts`). Seuls des totaux par personne sortent du module, jamais les opérations d'un compte que l'utilisateur ne voit pas.
- **Enveloppes** : une dépense répartie compte pour une enveloppe à hauteur de la part des membres de l'enveloppe (`spending.ts`). Une enveloppe personnelle ne compte que la part de son propriétaire ; une enveloppe partagée par les deux membres compte le total.
- On ne peut rembourser qu'une personne avec laquelle on partage au moins un compte.

**Limites connues.**

- Parts personnalisées par opération (montant libre pour chacun) : le modèle les permet (`transaction_shares`), l'interface propose seulement « partagée » ou « pour moi seul(e) ».
- Le solde n'est pas ventilé par compte : une dette regroupe tous les comptes partagés des deux personnes.
- Un remboursement supérieur à la dette inverse le sens (c'est l'autre qui doit alors la différence).

**Alternatives écartées.** Pourcentage calculé sur les revenus enregistrés (instable). Remboursement en virement (cloisonnement incompatible). Parts recalculées à la lecture avec les pourcentages courants (l'historique changerait en modifiant le compte). Remboursement écrivant les deux côtés (exception au cloisonnement).
