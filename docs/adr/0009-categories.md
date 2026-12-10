# ADR 0009 — Catégories

**Statut :** accepté (incrément 3a)

**Décisions.**

- Catégories et enveloppes sont une seule notion : une catégorie principale de dépense sera l'enveloppe du budget (incrément 4). Un seul choix à la saisie.
- Deux niveaux au plus. Une catégorie sert soit aux dépenses, soit aux revenus ; ce type est fixé à la création et hérité par les sous-catégories. Un virement n'a pas de catégorie (modifié par l'ADR 0012 : il peut porter une catégorie d'épargne).
- La catégorie d'une opération est facultative.
- Une catégorie est privée par défaut et se partage avec des membres choisis, comme un compte. Le partage se règle sur la catégorie principale et vaut pour ses sous-catégories. Seul le propriétaire la modifie, l'archive ou lui ajoute des sous-catégories.
- Sur un compte commun, une catégorie privée reste invisible aux autres membres : ils voient l'opération sans son nom, et leurs modifications la conservent (sauf changement de type d'opération). La saisie le signale.
- Pas de suppression : on archive. Les opérations gardent leur catégorie.
- Aucune catégorie n'est créée d'office.

**Alternatives écartées.** Deux notions distinctes (deux champs à remplir à chaque dépense). Une liste commune à toute l'instance (contraire au cloisonnement entre utilisateurs). N'autoriser sur un compte commun que les catégories partagées avec tous ses membres (cassé dès qu'un membre est ajouté au compte).
