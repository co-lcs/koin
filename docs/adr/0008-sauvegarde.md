# ADR 0008 — Sauvegarde de la base

**Statut :** accepté (incrément 2c)

**Décision.** Un conteneur dédié (`backup`, image PostgreSQL client + `openssl`) produit un dump SQL quotidien, compressé puis chiffré par une phrase de passe symétrique (`openssl enc`, AES-256-CBC, PBKDF2 600 000 itérations), relu avant d'être conservé, avec rétention de 14 jours. Détails et procédure : `docs/sauvegarde.md`.

**Raisons.** Format texte restaurable avec les seuls outils standards, sans dépendance propre au projet. Phrase symétrique : pas de paire de clés à gérer pour un usage à une seule personne. Le conteneur est séparé de l'application pour ne lui donner ni ses secrets (`AUTH_ENCRYPTION_KEY`) ni un accès au dump.

**Limites assumées.** `openssl enc` n'authentifie pas le chiffré ; l'intégrité repose sur la relecture à la création (CRC de gzip et fin de dump) et sur la restauration d'essai. Les dumps sont sur le même hôte que la base : la copie hors site reste à faire. Perdre `BACKUP_PASSPHRASE` ou `AUTH_ENCRYPTION_KEY` rend la sauvegarde inutilisable : ils se conservent hors du serveur.

**Alternatives écartées.** `age` ou GPG (outil de plus à installer et à maintenir pour ce besoin). `pg_dump` dans l'image de l'application (lui donnerait les secrets et gonflerait l'image). Cron sur l'hôte (configuration hors dépôt, non reproductible).
