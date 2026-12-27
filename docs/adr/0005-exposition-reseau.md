# ADR 0005 — Exposition réseau, sans Cloudflare Access

**Statut :** accepté

**Décision.** L'application est exposée publiquement via un tunnel Cloudflare, protégée par sa propre authentification. Cloudflare Access n'est pas placé devant l'application (il perturbe la synchronisation hors ligne et les notifications push de la PWA, et impose une double identification) ; il peut protéger une éventuelle page d'administration.

**Alternatives écartées.** Accès Tailscale uniquement (trop lourd pour les proches) ; Cloudflare Access sur toute l'application.

**Conséquences.** Aucune exposition publique avant l'incrément 1 (authentification) : jusque-là, accès LAN uniquement.

Les notifications push (ADR 0017) partent du serveur vers les services de push des navigateurs : une sortie HTTPS vers l'extérieur est nécessaire, aucune entrée supplémentaire.
