#!/usr/bin/env bash
# Laedt Poly-Haven-Dateien (CC0) aus dem GitHub-Spiegel und prueft jede Datei mit SHA-256 aus MANIFEST.tsv.
# Aufruf: fetch_ph.sh <ph-Klon-Ordner> <Ziel-Ordner> < liste   (Zeilen: "<repo> <pfad-praefix>")
set -euo pipefail
PH="${1:?}"; OUT="${2:?}"
mkdir -p "$OUT"
while read -r repo prefix; do
  [ -z "${repo:-}" ] && continue
  (cd "$PH/$repo" && git show HEAD:MANIFEST.tsv) | awk -F'\t' -v p="$prefix" 'index($1,p)==1 {print $1"\t"$3}' |
  while IFS=$'\t' read -r path sha; do
    dst="$OUT/$path"
    mkdir -p "$(dirname "$dst")"
    if [ -f "$dst" ] && echo "$sha  $dst" | sha256sum -c --quiet - 2>/dev/null; then continue; fi
    curl -sS --retry 3 -o "$dst" "https://raw.githubusercontent.com/zuujis-cc0/$repo/main/$path"
    echo "$sha  $dst" | sha256sum -c --quiet - || { echo "PRUEFSUMME FALSCH: $path"; rm -f "$dst"; }
  done
done
echo fertig
