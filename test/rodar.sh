#!/usr/bin/env bash
# Testa as regras (e as telas, com TELA=1) no emulador do Firebase. Precisa de Java.
set -euo pipefail
cd "$(dirname "$0")/.."
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
sed 's/EMAIL_DA_EMPREGADA/empregada@exemplo.test/; s/EMAIL_DO_EMPREGADOR/empregador@exemplo.test/' firestore.rules > "$d/firestore.rules"
echo '{"firestore":{"rules":"firestore.rules"},"emulators":{"auth":{"port":9099},"firestore":{"port":8080},"ui":{"enabled":false}}}' > "$d/firebase.json"
npx firebase emulators:exec --config "$d/firebase.json" --project demo-ponto --only auth,firestore \
  "node --test '$PWD/test/regras.test.js' ${TELA:+&& node '$PWD/test/tela.cjs'}"
