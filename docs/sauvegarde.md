# Sauvegarde et restauration

Un conteneur `backup` (voir `compose.yaml`, code dans `backup/`) fait chaque jour, à `BACKUP_HOUR_UTC` (3 h UTC par défaut), un dump SQL compressé et chiffré dans `data/backups/` : `koin-AAAAMMJJTHHMMSSZ.sql.gz.enc`. Il en fait aussi un au démarrage si le plus récent a plus de 23 h. Les dumps de plus de `BACKUP_KEEP_DAYS` jours (14 par défaut) sont supprimés, mais seulement après un dump réussi.

## Ce qui est protégé

- Chiffrement : `openssl enc -aes-256-cbc -pbkdf2 -iter 600000` avec la phrase `BACKUP_PASSPHRASE` (20 caractères minimum, transmise par l'environnement, jamais en argument de commande). Les fichiers sont en mode 600.
- Vérification : après chaque dump, le fichier est relu (déchiffré, décompressé, fin du dump présente). Un dump qui échoue est jeté, il ne reste pas de fichier partiel.
- Supervision : le healthcheck du conteneur passe au rouge s'il n'y a aucun dump de moins de 26 h (`docker compose ps`). Les échecs sont écrits dans `docker compose logs backup`.

## À garder hors du serveur

Sans ces deux valeurs, une sauvegarde est inutilisable. Conserve-les dans un gestionnaire de mots de passe, **pas seulement dans le `.env` du serveur** :

- `BACKUP_PASSPHRASE` : déchiffre les dumps.
- `AUTH_ENCRYPTION_KEY` : les secrets TOTP sont chiffrés avec elle dans la base ; sans elle, les 2FA restaurés sont inutilisables.

Facultatif, notifications : `VAPID_PRIVATE_KEY` se conserve avec le `.env`. La perdre ne fait perdre aucune donnée, mais chaque appareil doit se réabonner depuis « Mon compte » ; en générer une nouvelle avec `node scripts/make-vapid-keys.mjs`.

Les dumps vivent sur le même hôte que la base : ils protègent d'une erreur ou d'une corruption, pas de la perte du disque. La sauvegarde de l'hôte (qui inclut `data/backups/`) et, plus tard, une copie hors site complètent le dispositif.

## Dump à la demande

```
docker compose exec backup backup.sh
```

## Restaurer

La restauration charge un dump dans une base **vide et nouvelle** ; le script refuse la base active.

```
# 1. Créer une base vide
docker compose exec db psql -U "$POSTGRES_USER" -c "create database koin_restore"

# 2. Charger le dump choisi
docker compose exec backup restore.sh /backups/koin-AAAAMMJJTHHMMSSZ.sql.gz.enc koin_restore

# 3. Vérifier (comptes, utilisateurs, opérations)
docker compose exec db psql -U "$POSTGRES_USER" -d koin_restore -c "select count(*) from transactions"
```

Pour basculer l'application sur la base restaurée : arrêter `app` et `backup`, mettre `POSTGRES_DB=koin_restore` dans le `.env`, redémarrer (`docker compose up -d`). Pour repartir d'un serveur neuf, installer Koin avec le même `.env` (mêmes `BACKUP_PASSPHRASE` et `AUTH_ENCRYPTION_KEY`), y copier le dump dans `data/backups/`, puis suivre les étapes ci-dessus.

## Tester régulièrement

Une sauvegarde jamais restaurée n'est pas une sauvegarde. Restaurer dans une base de test (étapes 1 à 3) après la mise en place, puis de temps en temps, et la supprimer ensuite (`drop database koin_restore`).
