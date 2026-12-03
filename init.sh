#!/usr/bin/env bash
# Checagem completa do projeto (definicao de "pronto" de cada etapa):
# instala dependencias se faltarem, compila, faz o typecheck e roda todos os testes.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "==> Instalando dependencias (npm ci)"
  npm ci
fi

echo "==> Compilando contratos"
npx hardhat build

echo "==> Typecheck (tsc --noEmit)"
npx tsc --noEmit

echo "==> Testes"
npx hardhat test
