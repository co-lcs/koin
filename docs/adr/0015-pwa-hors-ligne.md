# ADR 0015 — PWA : installation, ajout hors ligne, lecture en cache

**Statut :** accepté (incrément 7a). Met en œuvre l'ADR 0004.

**Décisions.**

- **Installable** : `static/manifest.webmanifest` (nom, thème, icônes 192 / 512 / maskable, raccourci « Ajouter une opération »), icônes dessinées par `scripts/make-icons.mjs` (un « K » en Fraunces sur le vert Argile ; les PNG sont versionnés). Le manifeste, les icônes et `service-worker.js` sont des fichiers statiques : accessibles sans connexion.
- **Service worker** (`src/service-worker/`, enregistré par SvelteKit) :
  - fichiers de build et de `static/` mis en cache à l'installation, un cache par build (le nom dérive d'un hachage des fichiers) ; les anciens sont supprimés à l'activation ;
  - **pages lisibles hors ligne, liste blanche** : `/`, `/comptes`, `/enveloppes`, `/ajouter`, avec leurs `__data.json` (navigations côté client). Réseau d'abord : quand le réseau répond, on voit toujours la version à jour ; sinon la dernière copie vue (la requête avec ou sans paramètre, car le paramètre ne fait que choisir un compte). Seules les réponses 200 non redirigées sont gardées ;
  - jamais gardés : `/login`, `/logout`, `/admin`, `/account`, `/export`, `/operations/*`, `/graphes`, `/comptes/[id]`, `/healthz`, toute requête autre que GET. Une page jamais visitée affiche un repli en français (« Tu es hors ligne ») ;
  - la politique est un module pur testé (`src/lib/offline/cache-policy.ts`).
- **Confidentialité des copies** : elles contiennent des données financières en clair sur l'appareil (comme tout cache de navigateur). Le worker vide le cache des pages à chaque `POST /login` et `POST /logout` : un autre utilisateur du même navigateur ne voit jamais les pages du précédent. Si une session expire sans déconnexion, les copies restent jusqu'à la prochaine connexion.
- **File d'envoi** : une saisie faite sans réseau (ou si le serveur est injoignable) est gardée dans IndexedDB (`src/lib/offline/outbox.ts`) avec l'identifiant UUID du formulaire. Elle est envoyée dans l'ordre, une à la fois, par la **même action de formulaire** que la saisie en ligne (`POST /ajouter`, résultat lu avec `deserialize`) : validation Zod, récurrences et idempotence sont celles du serveur, sans second chemin à maintenir. Un renvoi par son auteur ne crée pas de doublon (ADR 0007).
- **Issue d'un envoi** (`classifyOutcome`, `drainOutbox`) : succès ou redirection vers une page → retirée ; refus de validation (HTTP 400, corps JSON) → marquée « refusée » avec le motif et laissée à l'utilisateur ; redirection vers `/login` → conservée, « Reconnexion requise » ; pas de réponse exploitable ou erreur serveur → conservée, l'envoi s'arrête (l'ordre est préservé) et reprend plus tard.
- **Déclencheurs** : retour du réseau, retour de l'onglet au premier plan, démarrage, nouvelle tentative toutes les 30 s s'il reste des éléments. Un seul envoi à la fois dans un onglet (`singleFlight`) et entre onglets (Web Locks quand disponibles).
- **La file appartient à un utilisateur** : chaque élément porte l'identifiant de son auteur, et seuls ceux de l'utilisateur connecté sont affichés et envoyés (`forUser`). Sans cela, des saisies faites hors ligne par une personne seraient envoyées au nom de la suivante sur le même navigateur. Les éléments d'une autre personne restent sur l'appareil, inchangés, jusqu'à sa prochaine connexion.
- **Interface** : indicateur d'état (`SyncStatus`) dans la barre latérale et dans l'en-tête mobile (« À jour », « Hors ligne · N en attente », « Reconnexion requise ») ; sur `/ajouter`, liste des saisies en attente (Annuler) et des refus (Retirer). Le formulaire passe en `use:enhance` ; en ligne, le comportement reste celui d'avant, et une erreur de validation conserve désormais ce qui a été saisi.

**Limites connues.**

- **Pas de synchronisation en arrière-plan** : elle se fait quand l'application est ouverte. Background Sync n'existe ni dans Safari ni dans Firefox, et l'écarter garde un comportement identique partout.
- Hors ligne : aucune modification ni suppression. Tous les types d'opération saisis dans le formulaire d'ajout (dépense, revenu, virement, avec ou sans répétition) passent par la même file, et le serveur les vérifie à l'envoi, avec les droits de la personne connectée : un refus est listé avec son motif. L'accueil hors ligne ne montre pas les saisies en attente dans ses listes, seulement le compteur.
- Une page lue hors ligne peut être périmée : c'est la dernière copie vue.
- Les caches d'une session expirée sans déconnexion subsistent jusqu'à la prochaine connexion.
- Le refus par le serveur d'une saisie déjà mise en file (compte archivé entre-temps, par exemple) n'est connu qu'à l'envoi : c'est pourquoi les refus sont listés avec leur motif.

**Alternatives écartées.** Endpoint JSON dédié à la synchronisation (second chemin de validation à tenir à jour). Background Sync (support partiel). Mise en cache de toutes les pages (données et droits d'un autre membre inclus dans des copies longue durée). Bibliothèque de service worker (dépendance de plus pour une stratégie de quelques dizaines de lignes). Édition hors ligne complète (conflits, voir ADR 0004).
