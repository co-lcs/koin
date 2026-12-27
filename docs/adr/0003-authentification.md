# ADR 0003 — Authentification

**Statut :** accepté. Incrément 1 : mot de passe, TOTP, codes de secours, sessions. Passkeys (WebAuthn) : incrément 7b, voir `0016-passkeys.md`.

## Décisions

- **Accès sur invitation uniquement.** Le premier admin est créé par une commande (`scripts/create-admin.mjs`) qui affiche un lien à usage unique. Les autres comptes sont invités par un admin depuis l'interface. Aucun email n'est envoyé pour l'instant : l'admin transmet le lien (valable 48 h pour une invitation, 24 h pour une réinitialisation).
- **Mots de passe :** Argon2id (19 Mio, 2 itérations, 1 voie). Minimum 12 caractères, sans règle de composition, refus d'une liste locale de mots de passe courants et de ceux contenant le nom ou l'email. Aucune requête externe.
- **Second facteur :** TOTP (RFC 6238) obligatoire, l'admin peut dispenser un utilisateur précis. Un pas de temps ne peut être accepté qu'une seule fois (anti-rejeu, mise à jour atomique). Le secret est chiffré en base (AES-256-GCM, clé `AUTH_ENCRYPTION_KEY`). 10 codes de secours de 80 bits, stockés hachés.
- **Sessions :** cookie `HttpOnly`, `SameSite=Lax`, `Secure` et préfixe `__Host-` en HTTPS. L'identifiant stocké en base est le hachage SHA-256 du jeton. Expiration après 30 jours d'inactivité. Une session « en attente » (mot de passe validé, second facteur à fournir) dure 10 minutes et ne donne accès à rien ; elle est remplacée par un nouveau jeton à la validation. Changer ou réinitialiser le mot de passe ferme les autres sessions.
- **Limitation de débit** (mémoire, instance unique) avec verrouillages croissants (1, 5, 15, 60 min) par couple IP+email, par IP, et par email toutes IP confondues (anti-force brute distribuée). Le verrouillage par couple évite qu'un tiers bloque un compte depuis une autre IP. L'IP réelle est lue dans `CF-Connecting-IP` uniquement si la connexion TCP provient d'un proxy listé dans `TRUSTED_PROXIES`.
- **Réponses uniformes :** même message et même temps de calcul pour un email inconnu ou un mauvais mot de passe.
- **Journal d'audit :** événements de sécurité uniquement, sans email, IP, jeton ni code.
- **En-têtes :** CSP à nonces (`default-src 'none'`), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, HSTS en HTTPS, `Cache-Control: no-store`. `style-src` garde `'unsafe-inline'` car Svelte pose des styles en ligne à l'exécution.

## Alternatives écartées

Bibliothèque d'authentification tierce complète ; inscription ouverte ; récupération par email (pas encore de SMTP) ; vérification des mots de passe via un service externe (fuite d'information, même partielle) ; expiration absolue des sessions en plus de l'inactivité (non demandée).

## Conséquences

- Perdre `AUTH_ENCRYPTION_KEY` rend tous les secrets TOTP inutilisables : la clé se sauvegarde avec le `.env`.
- Le limiteur en mémoire est remis à zéro à chaque redémarrage de l'application.
