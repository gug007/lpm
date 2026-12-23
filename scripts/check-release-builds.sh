#!/bin/sh
# check-release-builds.sh vX.Y.Z
#   Check that a published release has every build. A missing one fails the check
#   and opens a GitHub issue that names it; a later check that finds them all
#   closes the issue. The release workflow runs this last. The file names are
#   the ones website/lib/downloads.ts offers, plus the Linux host.
set -eu

TAG="$1"
TITLE="$TAG is missing a build"
export TITLE

files=$(gh release view "$TAG" --json assets --jq '.assets[].name')
missing=""
while IFS='|' read -r file name; do
  printf '%s\n' "$files" | grep -qxF -- "$file" || missing="$missing
- $name (\`$file\`)"
done <<'EOF'
lpm-desktop-macos-arm64.dmg|macOS, Apple Silicon
lpm-desktop-macos-amd64.dmg|macOS, Intel
lpm-desktop-windows-amd64-setup.exe|Windows installer
lpm-desktop-linux-amd64.deb|Linux .deb
lpm-desktop-linux-amd64.rpm|Linux .rpm
lpm-x86_64.AppImage|Linux AppImage
lpm-host-linux-amd64.tar.gz|Linux host
EOF

open=$(gh issue list --state open --limit 200 --json number,title \
  --jq '[.[] | select(.title == env.TITLE)][0].number // empty')

if [ -z "$missing" ]; then
  echo "$TAG has every build."
  [ -z "$open" ] || gh issue close "$open" --comment "$TAG has every build now."
  exit 0
fi

echo "::error title=$TITLE::Missing from $TAG:$(printf '%s' "$missing" | tr '\n' ' ')"
if [ -z "$open" ]; then
  gh issue create --title "$TITLE" --assignee "${GITHUB_REPOSITORY_OWNER:-@me}" --body "$TAG is out without:
$missing

Until it has them, lpm.cx offers the newest release that does. ${RUN_URL:+Re-running the failed jobs of $RUN_URL adds the missing files and closes this issue; if the build itself is broken, fix it and release again.}"
fi
exit 1
