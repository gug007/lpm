#!/bin/sh
# sign-release-file.sh VERSION FILE
#   Write FILE.sig, which lpm checks before it installs FILE
#   (desktop/frontend/src-tauri/src/updateproof.rs). The release workflow runs
#   this with the RELEASE_SIGNING_KEY secret; scripts/release-key.sh makes it.
set -eu

VERSION="$1"
FILE="$2"
KEYS="${RELEASE_KEYS_FILE:-$(dirname "$0")/../desktop/frontend/src-tauri/release-keys.txt}"

known=$(grep -v '^[[:space:]]*#' "$KEYS" | grep -c '[^[:space:]]' || true)
if [ -z "${RELEASE_SIGNING_KEY:-}" ]; then
  if [ "$known" = 0 ]; then
    echo "Not signing: there is no release key yet (scripts/release-key.sh)."
    exit 0
  fi
  echo "error: lpm refuses releases that aren't signed, and the RELEASE_SIGNING_KEY secret isn't set" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(umask 077 && printf '%s\n' "$RELEASE_SIGNING_KEY" > "$work/key.pem")

sha256=$(openssl dgst -sha256 -r "$FILE" | cut -d' ' -f1)
printf 'lpm-release-1\nversion %s\nfile %s\nsha256 %s\n' \
  "$VERSION" "$(basename "$FILE")" "$sha256" > "$work/signed"
openssl pkeyutl -sign -rawin -inkey "$work/key.pem" -in "$work/signed" -out "$work/signature"

public=$(openssl pkey -in "$work/key.pem" -pubout -outform DER | tail -c 32 | openssl base64 -A)
if ! grep -qxF "$public" "$KEYS"; then
  echo "error: RELEASE_SIGNING_KEY isn't the private half of a key in $KEYS, so lpm would refuse this release" >&2
  exit 1
fi

{
  cat "$work/signed"
  printf 'signature %s\n' "$(openssl base64 -A -in "$work/signature")"
} > "$FILE.sig"
echo "Signed $(basename "$FILE") $VERSION ($sha256)"
