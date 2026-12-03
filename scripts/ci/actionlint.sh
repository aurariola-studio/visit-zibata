#!/usr/bin/env bash
# Instala actionlint verificando su SHA-256 y revisa los flujos de .github/workflows.
#
# Atrapa errores de YAML, de expresiones y de shell antes de que un flujo corra. En el runner de Ubuntu usa
# además shellcheck, que ya viene instalado, sobre cada paso `run:`.
#
# El binario fijado por hash, por las mismas razones que Gitleaks (ver scripts/ci/gitleaks.sh). Para subir de
# versión: cambiar VERSION y SHA256 con la línea de `actionlint_<versión>_checksums.txt` de la release.
set -euo pipefail

VERSION="1.7.12"
SHA256="8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8"
URL="https://github.com/rhysd/actionlint/releases/download/v${VERSION}/actionlint_${VERSION}_linux_amd64.tar.gz"
DIR="${RUNNER_TEMP:-/tmp}/actionlint"
ARCHIVO="$DIR/actionlint.tar.gz"

coincide() { echo "${SHA256}  ${ARCHIVO}" | sha256sum --check --status 2>/dev/null; }

mkdir -p "$DIR"
# Un archivo en caché solo vale si su hash es el fijado.
if [ ! -f "$ARCHIVO" ] || ! coincide; then
  rm -f "$ARCHIVO"
  curl --fail --silent --show-error --location \
    --retry 5 --retry-max-time 120 --connect-timeout 15 \
    --output "$ARCHIVO" "$URL"
fi

if ! coincide; then
  rm -f "$ARCHIVO"
  echo "✗ El SHA-256 de actionlint ${VERSION} no coincide con el fijado en scripts/ci/actionlint.sh" >&2
  exit 1
fi

tar -xzf "$ARCHIVO" -C "$DIR" actionlint
"$DIR/actionlint" -color
