# Imagen del respaldo: la misma de la base (pg_dump y pg_restore de la misma versión) más OpenSSL para cifrar los
# respaldos cuando se define BACKUP_PASSPHRASE (ADR-039).
FROM timescale/timescaledb:2.28.3-pg15
RUN apk add --no-cache openssl
