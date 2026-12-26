#!/usr/bin/env bash
# Abre o jogo. Uso: ./run.sh [dev|release|phone]
#   dev      hot reload de TypeScript, Rust e RON (padrão)
#   release  build de produção otimizado
#   phone    versão para celular, servida na rede local (mostra o endereço para abrir no aparelho)
# As variáveis ROE_* funcionam nos dois modos: ROE_QUICKSTART=1 ./run.sh release
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/web"

mode="${1:-dev}"
case "$mode" in
  dev) script=app ;;
  release) script=start ;;
  phone) script=phone ;;
  *)
    echo "Uso: ./run.sh [dev|release|phone]" >&2
    exit 2
    ;;
esac
shift || true

for tool in cargo npm; do
  command -v "$tool" >/dev/null || { echo "Falta instalar: $tool" >&2; exit 1; }
done
if [[ "$mode" == phone ]] && ! command -v ffmpeg >/dev/null; then
  echo "Falta instalar: ffmpeg (converte os sons para o iPhone)" >&2
  exit 1
fi
if [[ ! -d "$(rustc --print sysroot)/lib/rustlib/wasm32-unknown-unknown" ]]; then
  echo "Falta o alvo WebAssembly. Rode: rustup target add wasm32-unknown-unknown" >&2
  exit 1
fi
# Instala as dependências na primeira vez e quando o lockfile mudar.
if [[ ! -e node_modules/.package-lock.json || package-lock.json -nt node_modules/.package-lock.json ]]; then
  npm install
fi

exec npm run "$script" -- "$@"
