#!/bin/sh
# Usage: restore.sh <dump.sql.gz.enc> <target-database>
# Loads a dump into an EXISTING, empty database. It never touches the live database by itself:
# restore to a new one, check it, then switch (see docs/sauvegarde.md).
set -eu
set -o pipefail

[ "$#" -eq 2 ] || { echo "usage: restore.sh <dump.sql.gz.enc> <target-database>" >&2; exit 2; }
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
: "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}"
export PGPASSWORD="$POSTGRES_PASSWORD"

file="$1"
target="$2"
if [ "$target" = "${POSTGRES_DB:-}" ]; then
	echo "restore: refusing to load into the live database ($target); pick a new one" >&2
	exit 2
fi

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$file" |
	gzip -dc |
	psql -v ON_ERROR_STOP=1 -q -h "${PGHOST:-db}" -U "$POSTGRES_USER" -d "$target" >/dev/null
echo "restore: $(basename "$file") loaded into $target"
