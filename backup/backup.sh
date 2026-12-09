#!/bin/sh
# Writes one encrypted dump: pg_dump | gzip | openssl (AES-256-CBC, PBKDF2), then proves it can be
# read back before keeping it. The passphrase only travels through the environment, never argv.
set -eu
set -o pipefail
umask 077

: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}" "${POSTGRES_PASSWORD:?}"
export PGPASSWORD="$POSTGRES_PASSWORD"
HOST="${PGHOST:-db}"
DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
ITER=600000

if [ "${#BACKUP_PASSPHRASE}" -lt 20 ]; then
	echo "backup: BACKUP_PASSPHRASE must be at least 20 characters" >&2
	exit 2
fi

mkdir -p "$DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
final="$DIR/koin-$stamp.sql.gz.enc"
part="$final.part"
trap 'rm -f "$part"' EXIT

pg_dump --no-owner --no-privileges -h "$HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" |
	gzip -9 |
	openssl enc -aes-256-cbc -pbkdf2 -iter "$ITER" -salt -pass env:BACKUP_PASSPHRASE -out "$part"

# Read it back: right passphrase, intact gzip, and the dump ran to its end.
openssl enc -d -aes-256-cbc -pbkdf2 -iter "$ITER" -pass env:BACKUP_PASSPHRASE -in "$part" |
	gzip -dc |
	tail -n 5 |
	grep -q 'PostgreSQL database dump complete' || {
	echo "backup: verification failed, dump discarded" >&2
	exit 1
}

mv "$part" "$final"
echo "backup: wrote $(basename "$final") ($(wc -c <"$final") bytes)"

# Only after a good dump: forget the ones older than the retention window.
find "$DIR" -maxdepth 1 -name 'koin-*.sql.gz.enc' -mtime "+$KEEP_DAYS" -exec rm -f {} +
