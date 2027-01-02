#!/usr/bin/env bash
# Lords of Forez, l'édition publique : son propre projet Railway, son propre jeton, jamais ceux de la famille.
#   RAILWAY_TOKEN=… SERVICE_PUBLIC=lords-of-forez ADRESSE_PUBLIQUE=https://… tools/deployer-publique.sh
set -euo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${RAILWAY_TOKEN:?le jeton du projet public}" "${SERVICE_PUBLIC:?le nom du service}" "${ADRESSE_PUBLIQUE:?https://…}"
case "$SERVICE_PUBLIC$ADRESSE_PUBLIQUE" in *auvergne*) echo "C'est le site de la famille. Arrêt." >&2; exit 1;; esac
[ -z "$(git status --porcelain)" ] || { git status --short >&2; exit 1; }
# Le Dockerfile reçoit EDITION de la variable du service : c'est Railway qui construit, pas cette machine.
# les noms seulement : aucune valeur ne s'affiche
noms="$(railway variables --service "$SERVICE_PUBLIC" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const v=JSON.parse(s);const il=["SESSION_SECRET","DATABASE_URL","MESURES_CLEF","EDITEUR_MODE","EDITEUR_COURRIEL","HEBERGEUR_ADRESSE"].filter(k=>!v[k]);if(v.EDITION!=="publique")il.push("EDITION=publique");console.log(il.join(", "))})')"
[ -z "$noms" ] || { echo "Réglages manquants : $noms" >&2; exit 1; }
essai="$(mktemp -d)"; trap 'rm -rf "$essai"' EXIT
pnpm -r --parallel typecheck
npx eslint .
npx vitest run --exclude '**/perf.test.ts' --exclude '**/duel.test.ts'
node tools/edition/verifier.mjs
node tools/edition/jumelles.mjs
tools/edition/construire.sh "$essai"
node tools/edition/controler.mjs "$essai"
for p in "siege" "siege --pc" "partie" "table"; do node tools/edition/parcours.mjs "$essai" $p; done
COMMIT="$(git rev-parse HEAD)"
railway variables --service "$SERVICE_PUBLIC" --set "GIT_COMMIT=$COMMIT" --skip-deploys >/dev/null
railway up --service "$SERVICE_PUBLIC" --ci
for _ in $(seq 40); do
  s="$(curl -fsS "$ADRESSE_PUBLIQUE/health" || true)"
  case "$s" in *"$COMMIT"*'"edition":"publique"'*|*'"edition":"publique"'*"$COMMIT"*) echo "en ligne : $COMMIT"; node tools/fumee-publique.mjs "$ADRESSE_PUBLIQUE"; exit 0;; esac
  sleep 15
done
echo "La santé n'annonce pas ce commit." >&2; exit 1
