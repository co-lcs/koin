# Small image for the nightly encrypted database dump: PostgreSQL client tools + the openssl CLI.
FROM postgres:17-alpine
RUN apk add --no-cache openssl
COPY backup.sh restore.sh loop.sh /usr/local/bin/
RUN chmod 0555 /usr/local/bin/backup.sh /usr/local/bin/restore.sh /usr/local/bin/loop.sh
# Runs as root on purpose: the bind-mounted ./data/backups is created by Docker as root, and this
# container only talks to the database and writes there. Files are created with mode 600.
ENTRYPOINT []
CMD ["/usr/local/bin/loop.sh"]
