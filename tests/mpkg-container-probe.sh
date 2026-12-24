#!/bin/sh
# Container roundtrip only: no Wallpaper Engine scene or Android validation.
set -eu
: "${REPKG:?Set REPKG to an executable RePKG v0.7.3 path}"
case "$REPKG" in /*) ;; *) echo 'REPKG must be an absolute path' >&2; exit 2;; esac
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
tmp=$(mktemp -d "$root/.mpkg-probe-XXXXXX")
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
mkdir "$tmp/input"
printf 'container-only test; not a wallpaper\n' > "$tmp/input/README.txt"
"$REPKG" repack "$tmp/input" -o "$tmp/container-only.mpkg" --en
"$REPKG" info "$tmp/container-only.mpkg" --en > "$tmp/info.txt"
grep -q 'PKGM0019' "$tmp/info.txt"
"$REPKG" extract "$tmp/container-only.mpkg" -o "$tmp/out" --en --no-tex-convert
cmp "$tmp/input/README.txt" "$tmp/out/README.txt"
echo 'PASS: PKGM0019 container roundtrip only; no scene or Android test'
