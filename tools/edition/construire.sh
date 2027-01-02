#!/usr/bin/env bash
# « Lords of Forez », construit à côté du jeu de la famille : tools/edition/construire.sh <dossier>
# Puis : PORT=8090 CLIENT_DIST=<dossier>/client node <dossier>/serveur/server.js
set -euo pipefail
cd "$(dirname "$0")/../.."
vers="$(realpath -m "${1:?dossier de sortie}")"
export EDITION=publique
mkdir -p "$vers"
(cd apps/client && npx vite build --outDir "$vers/client" --emptyOutDir --logLevel warn) & client=$!
(cd apps/server && SORTIE="$vers/serveur" node build.mjs) & serveur=$!
wait $client && wait $serveur
echo "construit dans $vers"
