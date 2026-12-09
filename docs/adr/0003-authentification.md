# ADR 0003 — Authentification

**Statut :** accepté (mise en œuvre à l'incrément 1)

**Décision.** Inscription sur invitation uniquement. Mot de passe (Argon2id) + TOTP, passkeys (WebAuthn) pour le déverrouillage quotidien, codes de secours. Sessions par cookie. Rate limiting applicatif en plus de Cloudflare.

**Alternatives écartées.** Bibliothèque d'authentification tierce complète (abandon ou dépendance forte) ; inscription ouverte ; OAuth externe.
