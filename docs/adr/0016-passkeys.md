# ADR 0016 — Passkeys (WebAuthn)

**Statut :** accepté (incrément 7b). Complète l'ADR 0003.

## Décisions

- **Une passkey suffit pour se connecter** : l'appareil prouve déjà la possession (clé privée) et l'identité (empreinte, visage ou code, `userVerification: required`). La connexion crée une session complète, sans mot de passe ni TOTP, et sans saisir d'adresse email (identifiants découvrables, `residentKey: required`).
- **Le parcours classique reste** : mot de passe + TOTP + codes de secours ne sont jamais retirés. Le garde de `/setup-2fa` est inchangé : un compte sans TOTP (et non dispensé) doit toujours le configurer avant d'atteindre `/account`, donc avant de pouvoir ajouter une passkey. Il n'existe pas de compte « passkey seulement » : pas de règle « dernière méthode » à faire respecter, le mot de passe est toujours là.
- **Bibliothèque** : `@simplewebauthn/server` et `/browser` (analyse CBOR/COSE, vérification des signatures, des origines et du `rpIdHash`). Écrire cela à la main sur du code de sécurité aurait été le plus risqué. Aucun script d'installation.
- **Relying party** : `rpID` = nom d'hôte de `ORIGIN`, origine attendue = `ORIGIN`. Changer de domaine rend les passkeys inutilisables (recréer depuis `/account` après connexion par mot de passe).
- **Défis** : table `webauthn_challenges`, un défi par cérémonie, valable 5 minutes, **supprimé à la première lecture** (`DELETE … RETURNING`, atomique) : un rejeu ne passe pas, un redémarrage du serveur ne casse pas une cérémonie en cours. Un défi d'inscription n'est utilisable que par l'utilisateur connecté qui l'a demandé. Purge horaire des défis expirés.
- **Stockage** (`passkeys`) : identifiant d'identifiant et clé publique (non secrets), compteur, transports, nom donné par la personne, dates. Jamais renvoyés à une page : la liste du compte ne contient que le nom et les dates.
- **Compteur** : mis à jour à chaque connexion ; un compteur qui ne progresse pas alors qu'il est non nul (copie possible de la clé) est refusé par la bibliothèque. Les passkeys synchronisées (iCloud, Google) restent à 0 et ne sont pas concernées.
- **Contrôles à la connexion** : le `userHandle` renvoyé par l'appareil doit être l'identifiant du propriétaire de l'identifiant ; un utilisateur désactivé est refusé ; l'erreur est la même quelle que soit la cause (« Connexion par passkey impossible »).
- **Débit** : demandes de défi limitées par adresse IP (elles créent une ligne), échecs de connexion limités par adresse IP avec verrouillages croissants.
- **Origine** : les endpoints JSON exigent `Origin = ORIGIN` (le contrôle CSRF de SvelteKit ne concerne que les formulaires).
- **Limites** : 10 passkeys par compte. Ajout, renommage et suppression depuis `/account`.
- **Réinitialisation par l'admin** : consommer un lien de réinitialisation supprime aussi toutes les passkeys du compte (appareil perdu ou prêté) en plus de fermer les sessions ; on en recrée une aussitôt après la connexion.
- **Service worker** : `POST /login/passkey/verify` vide le cache des pages comme `POST /login` (ADR 0015).
- **Audit** : `passkey_added`, `passkey_removed`, `passkey_login`, `passkey_login_failed`, sans identifiant d'identifiant ni clé.
- La CSP n'a pas besoin de changer : WebAuthn n'émet aucune requête externe.

## Limites connues

- WebAuthn exige HTTPS (ou `localhost`) : en production `ORIGIN` est déjà en HTTPS.
- Pas d'attestation (`attestationType: none`) : on ne cherche pas à savoir quel modèle d'appareil est utilisé.
- Pas d'accès par passkey à `/setup-2fa` ni aux liens d'invitation : on crée toujours le compte par mot de passe d'abord.

## Alternatives écartées

Implémentation maison de WebAuthn. Passkey en second facteur seulement (garde le mot de passe à saisir). Compte 100 % passkey (la perte des appareils ne se rattraperait que par l'admin). Défis en mémoire ou dans un cookie signé (perdus au redémarrage ; un cookie ne garantit pas l'usage unique).
