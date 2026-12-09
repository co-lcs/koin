# Small image for the nightly encrypted database dump: PostgreSQL client tools + the openssl CLI.
FROM postgres:17-alpine
RUN apk add --no-cache openssl
COPY backup.sh restore.sh loop.sh /usr/local/bin/
RUN chmod 0555 /usr/local/bin/backup.sh /usr/local/bin/restore.sh /usr/local/bin/loop.sh
# Dumps are written by the postgres user; nothing here needs root.
USER postgres
ENTRYPOINT []
CMD ["/usr/local/bin/loop.sh"]
