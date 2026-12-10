# ADR 0011 — Récurrences

**Statut :** accepté (incrément 3c)

**Décisions.**

- Les opérations sont créées automatiquement à l'échéance, par l'application elle-même (au démarrage, toutes les heures, et après une création ou une modification). Les échéances manquées pendant une coupure sont rattrapées.
- Chaque échéance est créée une seule fois (verrou de ligne et transaction). Une opération créée n'a plus de lien avec la récurrence : la modifier ou la supprimer est définitif.
- Fréquence : toutes les N semaines, mois ou années. Les dates sont comptées depuis la date de départ : le 31 tombe en fin de mois court puis revient au 31.
- Créer ou modifier une récurrence ne crée jamais d'opération datée d'avant aujourd'hui. Une opération répétée saisie avec une date future est seulement programmée.
- Droits identiques à ceux des opérations. Aucune validation à l'échéance ; un montant variable se corrige après coup.
- Suspendue si un compte est archivé, ou si plus aucun utilisateur actif n'est membre de tous ses comptes (personne ne pourrait l'arrêter). Les échéances passent alors sans rien créer et ne sont pas rattrapées. Quiconque la voit peut la supprimer.

**Alternatives écartées.** Confirmation à chaque échéance (un geste de plus à chaque fois). Tâche cron externe ou conteneur dédié (une instance unique suffit). Calculer la date suivante à partir de la précédente (le 31 dériverait vers le 28).
