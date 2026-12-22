#!/bin/sh
# Crea il file .env con segreti nuovi e casuali. Non tocca un .env che esiste già.
set -e
cd "$(dirname "$0")"
if [ -f .env ]; then echo "Il file .env esiste già: lo lascio com'è."; exit 0; fi
caso() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
cp .env.example .env
sed -i.bak \
  -e "s|^SEGRETO=.*|SEGRETO=$(caso 48)|" \
  -e "s|^CODICE_INSTALLAZIONE=.*|CODICE_INSTALLAZIONE=$(caso 24)|" \
  -e "s|^POSTIZ_JWT=.*|POSTIZ_JWT=$(caso 48)|" \
  -e "s|^POSTIZ_DB_PASSWORD=.*|POSTIZ_DB_PASSWORD=$(caso 32)|" \
  -e "s|^TEMPORAL_DB_PASSWORD=.*|TEMPORAL_DB_PASSWORD=$(caso 32)|" \
  -e "s|^LISTMONK_DB_PASSWORD=.*|LISTMONK_DB_PASSWORD=$(caso 32)|" \
  -e "s|^LISTMONK_ADMIN_PASSWORD=.*|LISTMONK_ADMIN_PASSWORD=$(caso 20)|" .env
rm -f .env.bak
chmod 600 .env
echo "Fatto: .env creato. La password di listmonk (utente admin) è nel file, alla riga LISTMONK_ADMIN_PASSWORD."
echo "Il codice per il primo account di JazzSocial è nel file, alla riga CODICE_INSTALLAZIONE."
