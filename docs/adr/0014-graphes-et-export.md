# ADR 0014 — Graphes et export CSV

**Statut :** accepté (incrément 6)

**Décisions.**

- **Bibliothèque** : `layerchart` (2.x, pour Svelte 5, avec `d3-scale`) pour les quatre graphes : patrimoine, dépenses par catégorie, prévu vs réel et diagramme de flux (Sankey). Elle n'a pas de script d'installation, donc `pnpm-workspace.yaml` n'a rien à autoriser. La version est figée (`2.17.1`) : la `2.17.2` avait moins d'un jour et la règle d'âge minimum des paquets de pnpm obligeait à l'exclure, ce que nous refusons pour une dépendance de plus.
- **Couleurs** : aucune couleur codée en dur. `src/lib/styles/charts.css` relie les variables de la bibliothèque aux jetons Argile, et les séries utilisent `--s1` à `--s5` déjà définis dans les quatre thèmes (pas de variables `--chart-*` en plus).
- **Alternative textuelle** : chaque graphe est suivi d'un tableau des mêmes valeurs (`ChartTable`, `<details>`), pour les lecteurs d'écran et pour lire un montant exact.
- **Montants** : les graphes manipulent des centimes entiers ; ils ne sont convertis qu'à l'affichage (`formatEuros`, `formatAmount`).
- **Part de l'utilisateur** : « dépenses par catégorie » et le diagramme de flux comptent ce que l'utilisateur supporte, comme les enveloppes (ADR 0013) : sa ligne de `transaction_shares` si la dépense est répartie, sinon la dépense entière pour son auteur seulement. Un remboursement n'est pas une dépense.
- **Revenus** : ils ne sont pas répartis entre membres ; un revenu compte pour son auteur.
- **Catégories** : une catégorie dont l'utilisateur n'est pas membre n'est jamais nommée, elle tombe dans « Autres ». Au plus cinq catégories s'affichent, le reste est regroupé.
- **Patrimoine** : somme des soldes en fin de mois des comptes non archivés de l'utilisateur, selon la même arithmétique que le solde d'un compte (les virements entre ses comptes s'annulent).
- **Prévu et réel** : somme des enveloppes de dépenses du budget personnel, mois par mois (`budgetSeries`, qui réutilise `getBudget`). Le graphe n'apparaît que si un montant est alloué.
- **Séparation du code** : les requêtes sur `transactions` restent dans `src/lib/server/accounts/` (`reports.ts`, `export.ts`) et ne renvoient que des totaux ; les calculs purs (périodes, regroupement, construction du Sankey) sont dans `src/lib/reports.ts`.
- **Export CSV** (`GET /export?du=&au=`, connecté uniquement) : toutes les opérations que l'utilisateur voit entre deux dates incluses, période de dix ans au plus (400 sinon). Colonnes : date, compte, type, montant, ma part, catégorie (si visible), tags, note, auteur, autre compte ou bénéficiaire. Format pour un tableur français : séparateur `;`, virgule décimale, BOM UTF-8, fins de ligne CRLF, montants signés sans séparateur de milliers.
- **Injection de formules** : une cellule de texte qui commence par `=`, `+`, `-`, `@`, tabulation ou retour chariot reçoit une apostrophe, puisque notes et tags sont saisis par les utilisateurs (`src/lib/csv.ts`). Seuls les montants formatés par le code échappent à ce garde-fou.
- Réponse en `attachment` et `Cache-Control: no-store` ; le nom du fichier ne contient que les dates. Aucune donnée dans les journaux.

**Limites connues.**

- Le graphe « prévu et réel » ne porte que sur le budget personnel (ou celui choisi par le paramètre `budget`), pas sur la somme des budgets.
- Le patrimoine ne tient pas compte des comptes archivés, même pour les mois où ils étaient ouverts.
- Le diagramme de flux traite un revenu saisi sur un compte commun comme appartenant à son auteur.

**Alternatives écartées.** Graphes en SVG maison (aucune dépendance, mais beaucoup de code à écrire et à tester, dont le Sankey). Échelle de temps pour l'axe du patrimoine (ses repères tombent sur des minuits locaux et décalent les mois). Export par compte seulement (pas de vue globale).
