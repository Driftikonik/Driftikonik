#!/usr/bin/env bash
# Lädt Poly-Haven-Modelle (CC0) aus dem GitHub-Spiegel, prüft SHA-256
set -uo pipefail
PH=${PH:?Ordner mit den Spiegel-Klonen (git clone --filter=blob:none --no-checkout)}
OUT=${PH_SRC:?Zielordner}
RES=${1:-1k}
while read -r repo id; do
  [ -z "${repo:-}" ] && continue
  (cd "$PH/polyhaven-models-$repo" && git show HEAD:MANIFEST.tsv) | awk -F'\t' -v p="$id/$RES/" 'index($1,p)==1 {print $1"\t"$3}' |
  while IFS=$'\t' read -r path sha; do
    dst="$OUT/$path"; mkdir -p "$(dirname "$dst")"
    if [ -f "$dst" ] && echo "$sha  $dst" | sha256sum -c --quiet - 2>/dev/null; then continue; fi
    curl -sS --retry 3 -o "$dst" "https://raw.githubusercontent.com/zuujis-cc0/polyhaven-models-$repo/main/$path"
    echo "$sha  $dst" | sha256sum -c --quiet - 2>/dev/null || { echo "PRUEFSUMME FALSCH: $path"; rm -f "$dst"; }
  done
  echo "ok $id $RES"
done < "$(dirname "$0")/props-src.txt"
echo FERTIG $RES
