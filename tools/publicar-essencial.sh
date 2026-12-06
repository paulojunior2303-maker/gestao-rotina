#!/usr/bin/env bash
# Publica o site do FlowFire Essencial (…/gestao-rotina/essencial/) num passo só: build --essencial e envio de
# essencial/index.html + essencial/icon-180.png para o main. Só essa pasta muda no main (e, na primeira vez, uma linha
# do pages.yml para o site copiar a pasta), então o APK oficial NÃO é gerado. Rodar no ramo essencial.
# Uso: bash tools/publicar-essencial.sh "Mensagem do commit"
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(git rev-parse --abbrev-ref HEAD)" = essencial ] || { echo "Rode no ramo essencial."; exit 1; }
python3 build.py --essencial >/dev/null
git fetch -q origin main
wt=$(mktemp -d)
git worktree add -q --detach "$wt" origin/main
mkdir -p "$wt/essencial"
cp dist/gestao-rotina-essencial.html "$wt/essencial/index.html"
cp android-app/essencial/icon-180.png "$wt/essencial/icon-180.png"
(
  cd "$wt"
  # o site precisa copiar a pasta essencial/ (uma vez só; aprovado pelo usuário)
  if ! grep -q "essencial" .github/workflows/pages.yml; then
    sed -i 's#^          if \[ -d enxuto \]; then cp -r enxuto _site/; fi#&\n          if [ -d essencial ]; then cp -r essencial _site/; fi#' .github/workflows/pages.yml
    sed -i 's#site de teste em /teste/ e cópia enxuta em /enxuto/.#site de teste em /teste/, cópia enxuta em /enxuto/ e FlowFire Essencial em /essencial/.#' .github/workflows/pages.yml
    grep -q "cp -r essencial _site/" .github/workflows/pages.yml || { echo "Não consegui ajustar o pages.yml"; exit 1; }
  fi
  git add essencial/index.html essencial/icon-180.png .github/workflows/pages.yml
  if git diff --cached --quiet; then echo "Nada mudou no site do Essencial."; exit 0; fi
  git commit -q -m "${1:-FlowFire Essencial: site atualizado}

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01SbQRKQymqjjB76xe8kCUEP"
  git push -q origin HEAD:main
  echo "Site do Essencial enviado: $(git rev-parse --short HEAD)"
)
git worktree remove --force "$wt"
