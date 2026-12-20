#!/bin/sh
# release-key.sh [--no-secret] [FILE]
#   Make the key lpm's releases are signed with. The private half goes to FILE
#   (~/lpm-release-key.pem) and to this repository's RELEASE_SIGNING_KEY secret;
#   the public half is added to release-keys.txt, which is built into lpm.
#
#   Keep FILE somewhere safe, like a password manager, then delete it. A copy of
#   lpm only takes releases signed with a key it was built with, so before
#   changing keys, ship a release that has both, signed with the old one.
set -eu

SECRET=1
if [ "${1:-}" = "--no-secret" ]; then
  SECRET=0
  shift
fi
FILE="${1:-$HOME/lpm-release-key.pem}"
KEYS="${RELEASE_KEYS_FILE:-$(dirname "$0")/../desktop/frontend/src-tauri/release-keys.txt}"

if [ -e "$FILE" ]; then
  echo "error: $FILE is already there" >&2
  exit 1
fi
if [ "$SECRET" = 1 ] && ! gh auth status >/dev/null 2>&1; then
  echo "error: sign in to GitHub first: gh auth login" >&2
  exit 1
fi
if ! (umask 077 && openssl genpkey -algorithm ed25519 -out "$FILE") 2>/dev/null; then
  rm -f "$FILE"
  echo "error: this needs OpenSSL 3 (brew install openssl)" >&2
  exit 1
fi

public=$(openssl pkey -in "$FILE" -pubout -outform DER | tail -c 32 | openssl base64 -A)
if [ "$SECRET" = 1 ]; then
  gh secret set RELEASE_SIGNING_KEY < "$FILE"
fi
echo "$public" >> "$KEYS"

echo "Public key $public added to $KEYS: commit it, and lpm checks releases from the next one on."
echo "Private key in $FILE: put a copy somewhere safe, then delete it."
