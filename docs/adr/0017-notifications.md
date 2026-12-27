# ADR 0017 — Notifications push

**Statut :** accepté (incrément 7c).

## Décisions

- **Alertes** (chacune désactivable dans « Mon compte ») : enveloppe dépassée ; activité de l'autre membre d'un compte partagé (dépense partagée ajoutée, remboursement reçu) ; opération récurrente créée. Pas d'alerte de solde bas.
- **Contenu détaillé** : nom de l'enveloppe, montants, note, auteur. C'est un choix de commodité : un montant peut s'afficher sur un écran verrouillé. D'où les interrupteurs par type d'alerte et la possibilité de retirer un appareil.
- **Une notification ne cite que ce que son destinataire peut voir.** Dépense partagée : auteur, montant, note de l'opération (jamais la catégorie ni le compte, qui peuvent être privés). Remboursement : seulement l'auteur et le montant. Enveloppe : seulement pour les membres de cette enveloppe, et seulement si un montant est prévu (une enveloppe sans plan n'est pas « dépassée »). L'auteur d'une dépense n'est pas prévenu de sa propre dépense partagée.
- **Une alerte d'enveloppe par enveloppe, personne et mois** (`notification_log`, clé unique), au premier dépassement. Seules les opérations du mois courant en déclenchent.
- **Standard Web Push** : bibliothèque `web-push` (chiffrement RFC 8291, signature VAPID), clés `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (`scripts/make-vapid-keys.mjs`). Le contenu est chiffré pour le navigateur : Google, Apple et Mozilla relaient sans pouvoir le lire ; ils voient l'adresse d'abonnement, la taille et l'heure. Le contact VAPID est l'adresse publique de l'application, jamais une personne.
- **Fonction facultative** : sans clés, l'application démarre, la section est masquée et rien n'est envoyé.
- **Protection contre le SSRF** : le serveur écrit à l'adresse fournie par le navigateur, donc un utilisateur connecté pourrait faire appeler n'importe quelle adresse interne. Seules sont acceptées les adresses https des services de push connus (FCM, Mozilla, Apple, Windows), sans port ni identifiants (`isAllowedEndpoint`, testé). `PUSH_EXTRA_HOSTS` ajoute des hôtes pour les tests seulement.
- **Appareils** (`push_subscriptions`) : un par navigateur, 10 au plus. L'adresse (un droit d'envoi) n'est jamais renvoyée à une page ni journalisée ; l'appareil courant se reconnaît par son empreinte SHA-256. Un navigateur appartient à la dernière personne qui s'y est abonnée. Une réponse 404 ou 410 supprime l'abonnement ; cinq échecs de suite aussi.
- **Déconnexion** : le service worker supprime l'abonnement du navigateur à `POST /logout` (les alertes d'une personne ne doivent pas arriver chez la suivante). La ligne serveur disparaît à l'envoi suivant. Une session expirée sans déconnexion ne le fait pas ; l'abonnement reste lié à l'ancienne personne jusqu'à ce que quelqu'un s'abonne sur ce navigateur.
- **Architecture** : les services de comptes n'importent pas les notifications. Ils annoncent (`emitTransactionSaved`) après la validation de la transaction ; un écouteur (`triggers.ts`) décide. Un échec d'envoi ne touche jamais l'opération enregistrée. Seuls l'identifiant et le nom de l'erreur sont journalisés.
- **Navigateur** : la permission n'est demandée qu'au clic sur « Activer sur cet appareil ». Le service worker affiche la notification (`push`), ouvre ou active la page voulue (`notificationclick`, chemin interne uniquement : une adresse externe est ramenée à `/`) et réabonne si le navigateur renouvelle l'abonnement (`pushsubscriptionchange`).
- **Test** : bouton « Envoyer une notification de test », une par minute et par personne.

## Limites connues

- Sur iPhone et iPad, les notifications n'existent que pour l'application ajoutée à l'écran d'accueil (iOS 16.4 ou plus) ; l'interface l'explique.
- Perdre `VAPID_PRIVATE_KEY` oblige chaque appareil à se réabonner (aucune donnée perdue). La clé se conserve avec le `.env` (`docs/sauvegarde.md`).
- Après une longue indisponibilité, une récurrence en retard crée une opération (et une alerte) par échéance manquée.
- Pas de file de réessai : une alerte non acceptée par le service de push n'est pas renvoyée.
- Le gestionnaire `push` du service worker n'a pas de test de bout en bout (le navigateur de test refuse la permission) ; sa lecture du message (`parsePayload`) est testée.

## Alternatives écartées

Notifications génériques seulement (non retenu par l'utilisateur) ; alerte de solde bas (seuil à gérer, peu de valeur au début) ; implémentation maison du chiffrement Web Push ; passer par un service tiers de notifications (donnerait les montants à un tiers) ; permission demandée dès la première visite (refusée à coup sûr par les navigateurs, mauvaise pratique).
