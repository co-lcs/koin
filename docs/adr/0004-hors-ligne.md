# ADR 0004 — Mode hors ligne : ajout uniquement

**Statut :** accepté. Mise en œuvre à l'incrément 7a : voir `0015-pwa-hors-ligne.md`.

**Décision.** Service worker + IndexedDB. Lecture depuis le cache et ajout de transactions hors ligne, envoyées plus tard avec un identifiant UUID généré côté client (idempotence). Modification et suppression de données déjà synchronisées nécessitent une connexion.

**Alternatives écartées.** Édition hors ligne complète (conflits de synchronisation trop complexes pour le gain).
