#!/bin/sh
# Runs backup.sh once a day at BACKUP_HOUR_UTC (default 03), and once at start if the newest dump
# is more than a day old. A failure is logged and retried the next day; the container healthcheck
# turns red when no fresh dump exists.
set -u
HOUR="${BACKUP_HOUR_UTC:-3}"
DIR="${BACKUP_DIR:-/backups}"

run() {
	/usr/local/bin/backup.sh || echo "backup: FAILED at $(date -u +%FT%TZ)" >&2
}

mkdir -p "$DIR"
if ! find "$DIR" -maxdepth 1 -name 'koin-*.sql.gz.enc' -mmin -1380 | grep -q .; then
	# The database may still be starting: wait for it before the first attempt.
	for _ in 1 2 3 4 5 6 7 8 9 10; do
		pg_isready -q -h "${PGHOST:-db}" -U "${POSTGRES_USER:-koin}" && break
		sleep 3
	done
	run
fi

while true; do
	now=$(date -u +%s)
	next=$(date -u -d "$(date -u +%F) ${HOUR}:00:00" +%s)
	[ "$next" -le "$now" ] && next=$((next + 86400))
	sleep $((next - now))
	run
done
