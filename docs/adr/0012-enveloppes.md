# ADR 0012 — Budget par enveloppes

**Statut :** accepté (incrément 4)

**Décisions.**

- Une enveloppe est une catégorie principale de dépense ou d'épargne ; ses sous-catégories comptent dedans.
- Un budget regroupe les enveloppes qui ont exactement les mêmes membres : « Perso » pour les catégories privées, « Commun » pour les partagées. Chacun a ses revenus prévus et son « reste à répartir ».
- L'épargne est un troisième type de catégorie, le seul qu'un virement puisse porter.
- Le « dépensé » d'une enveloppe compte les opérations du mois qui portent sa catégorie, y compris depuis le compte privé d'un membre. Les autres membres n'en voient que le total, jamais l'opération, le compte ni la note.
- Revenus prévus et montants alloués sont saisis, et valent pour le mois et les suivants jusqu'à la prochaine saisie. Pas de report du non-dépensé. Les mois passés sont en lecture seule ; on peut préparer les douze suivants.
- Tout membre d'une enveloppe peut l'allouer ; seul le propriétaire la renomme, la partage ou l'archive.
- Une enveloppe archivée disparaît à partir de son mois d'archivage, sauf si de l'argent y a été dépensé.

**Limites.** Changer les membres d'une catégorie la déplace de budget, historique compris, et les revenus prévus sont attachés au groupe de membres. Un remboursement saisi en revenu ne diminue pas le dépensé. Les dépenses sans catégorie n'apparaissent dans aucune enveloppe.

**Alternatives écartées.** Un budget unique du foyer (expose les revenus de chacun). Recopier les montants à chaque début de mois (tâche en plus, sans bénéfice puisque le passé ne s'écrit jamais).
