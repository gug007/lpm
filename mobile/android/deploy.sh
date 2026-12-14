#!/bin/bash
set -euo pipefail

# Builds the signed phone and watch bundles and sends them to Google Play for
# review, with the store listing in metadata/.
#   ./deploy.sh [release-notes/]     the notes for each language in metadata/,
#                                    as en.txt, es.txt…, at most 500 characters each
# TRACK picks the track (production; the watch app goes to wear:<TRACK>),
# APPS what ships ("phone wear"), VERSION_CODE and VERSION_NAME pin the version.

PACKAGE="cx.lpm.mobile"
GRADLE_FILE="app/build.gradle.kts"
WEAR_GRADLE_FILE="wear/build.gradle.kts"
BUNDLE="app/build/outputs/bundle/release/app-release.aab"
WEAR_BUNDLE="wear/build/outputs/bundle/release/wear-release.aab"
# Play takes a version code once per listing, so the watch's sit above the phone's.
WEAR_CODE_OFFSET=1000000
TRACK="${TRACK:-production}"
APPS="${APPS:-phone wear}"
JSON_KEY="${PLAY_JSON_KEY:-$HOME/.lpm/keys/lpm-play-publisher.json}"
NOTES="${1:-}"
NOTES_LIMIT=500
SKIP_NOTES=true

if [ -n "$NOTES" ]; then
  [ -d "$NOTES" ] || { echo "No release notes folder at $NOTES." >&2; exit 1; }
  NOTES="$(cd "$NOTES" && pwd)"
  SKIP_NOTES=false
fi

cd "$(dirname "$0")"

SHIP_PHONE=false
SHIP_WEAR=false
for app in $APPS; do
  case "$app" in
    phone) SHIP_PHONE=true ;;
    wear) SHIP_WEAR=true ;;
    *) echo "APPS takes phone and wear, not $app." >&2; exit 1 ;;
  esac
done
$SHIP_PHONE || $SHIP_WEAR || { echo "APPS names nothing to ship." >&2; exit 1; }

[ -f "$JSON_KEY" ] || { echo "No Google Play key at $JSON_KEY (set PLAY_JSON_KEY)." >&2; exit 1; }
command -v fastlane >/dev/null || { echo "fastlane isn't installed (brew install fastlane)." >&2; exit 1; }

check_length() {
  local length
  length=$(LC_ALL=en_US.UTF-8 wc -m < "$1" | tr -d ' ')
  if [ "$length" -gt "$2" ]; then
    echo "$1 is $length characters; Google Play takes $2." >&2
    exit 1
  fi
}

# Checked before the build, so a long field fails now rather than after Gradle.
METADATA=$(mktemp -d)
for dir in metadata/*/; do
  dir=${dir%/}
  locale=$(basename "$dir")
  check_length "$dir/title.txt" 30
  check_length "$dir/short_description.txt" 80
  check_length "$dir/full_description.txt" 4000
  cp -RL "$dir" "$METADATA/$locale"
  if [ -n "$NOTES" ]; then
    notes="$NOTES/${locale%%-*}.txt"
    [ -f "$notes" ] || { echo "No release notes for $locale at $notes." >&2; exit 1; }
    check_length "$notes" "$NOTES_LIMIT"
    mkdir -p "$METADATA/$locale/changelogs"
    cp "$notes" "$METADATA/$locale/changelogs/default.txt"
  fi
done

if [ -z "${JAVA_HOME:-}" ] && ! /usr/libexec/java_home >/dev/null 2>&1; then
  for jdk in "$HOME"/.gradle/jdks/*/jdk-*/Contents/Home /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home; do
    if [ -d "$jdk" ]; then export JAVA_HOME="$jdk"; break; fi
  done
fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

read_code() { sed -nE 's/^[[:space:]]*versionCode = ([0-9_]+).*/\1/p' "$1" | head -1 | tr -d _; }
read_name() { sed -nE 's/^[[:space:]]*versionName = "([^"]+)".*/\1/p' "$1" | head -1; }

CURRENT_CODE=$(read_code "$GRADLE_FILE")
CURRENT_NAME=$(read_name "$GRADLE_FILE")
CURRENT_WEAR_CODE=$(read_code "$WEAR_GRADLE_FILE")
CURRENT_WEAR_NAME=$(read_name "$WEAR_GRADLE_FILE")
IOS_NAME=$(sed -nE 's/^[[:space:]]*MARKETING_VERSION:[[:space:]]*"([0-9.]+)".*/\1/p' ../ios/project.yml | head -1)
for file in "$GRADLE_FILE:$CURRENT_CODE:$CURRENT_NAME" "$WEAR_GRADLE_FILE:$CURRENT_WEAR_CODE:$CURRENT_WEAR_NAME"; do
  IFS=: read -r path code name <<< "$file"
  if [ -z "$code" ] || [ -z "$name" ]; then
    echo "Couldn't read versionCode and versionName from $path." >&2
    exit 1
  fi
done

# Google Play refuses a version code it has seen, so every upload takes the next
# one; the name follows the iOS app's.
NEW_CODE="${VERSION_CODE:-$((CURRENT_CODE + 1))}"
NEW_NAME="${VERSION_NAME:-${IOS_NAME:-$CURRENT_NAME}}"
NEW_WEAR_CODE=$((NEW_CODE + WEAR_CODE_OFFSET))

# Written as 1_000_012, the way the watch's build file spells it.
grouped() { printf '%d_%03d_%03d' $(($1 / 1000000)) $(($1 / 1000 % 1000)) $(($1 % 1000)); }

set_file_version() {
  sed -i '' -E \
    -e "s/(versionCode = )[0-9_]+/\1$2/" \
    -e "s/(versionName = )\"[^\"]*\"/\1\"$3\"/" \
    "$1"
}

set_version() {
  set_file_version "$GRADLE_FILE" "$1" "$2"
  set_file_version "$WEAR_GRADLE_FILE" "$(grouped "$3")" "$4"
}

if [ "$NEW_CODE" != "$CURRENT_CODE" ] || [ "$NEW_NAME" != "$CURRENT_NAME" ] ||
  [ "$NEW_WEAR_CODE" != "$CURRENT_WEAR_CODE" ] || [ "$NEW_NAME" != "$CURRENT_WEAR_NAME" ]; then
  set_version "$NEW_CODE" "$NEW_NAME" "$NEW_WEAR_CODE" "$NEW_NAME"
  echo "▸ Version $CURRENT_NAME ($CURRENT_CODE) → $NEW_NAME ($NEW_CODE), watch $NEW_WEAR_CODE"
  # A deploy that doesn't finish uploads nothing, so it shouldn't use up a version code.
  restore_version() {
    [ $? -eq 0 ] && return
    set_version "$CURRENT_CODE" "$CURRENT_NAME" "$CURRENT_WEAR_CODE" "$CURRENT_WEAR_NAME"
    echo "▸ Deploy failed; version back to $CURRENT_NAME ($CURRENT_CODE)" >&2
  }
  trap restore_version EXIT
else
  echo "▸ Version $NEW_NAME ($NEW_CODE), watch $NEW_WEAR_CODE (unchanged)"
fi

# Two Gradle runs: lint crashes on a missing generated file when the checks and
# the release build share one.
echo "▸ Checking…"
./gradlew check -PwarningsAsErrors=true

TASKS=()
$SHIP_PHONE && TASKS+=(:app:bundleRelease)
$SHIP_WEAR && TASKS+=(:wear:bundleRelease)
echo "▸ Building the bundles…"
./gradlew "${TASKS[@]}" -PwarningsAsErrors=true

# upload <bundle> <track> <skip listing>: the listing is shared and goes up with the phone.
upload() {
  FASTLANE_SKIP_UPDATE_CHECK=1 FASTLANE_HIDE_CHANGELOG=1 FASTLANE_OPT_OUT_USAGE=1 \
  FASTLANE_HIDE_GITHUB_ISSUES=1 CI=1 fastlane run upload_to_play_store \
    package_name:"$PACKAGE" \
    json_key:"$JSON_KEY" \
    aab:"$1" \
    track:"$2" \
    metadata_path:"$METADATA" \
    skip_upload_changelogs:"$SKIP_NOTES" \
    skip_upload_metadata:"$3" \
    skip_upload_images:true \
    skip_upload_screenshots:true \
    skip_upload_apk:true
}

if $SHIP_PHONE; then
  echo "▸ Uploading the phone app, $NEW_NAME ($NEW_CODE), to the $TRACK track…"
  upload "$BUNDLE" "$TRACK" false
  # Play now holds this version code, so a failed watch upload keeps it.
  trap - EXIT
fi

if $SHIP_WEAR; then
  echo "▸ Uploading the watch app, $NEW_NAME ($NEW_WEAR_CODE), to the wear:$TRACK track…"
  if ! upload "$WEAR_BUNDLE" "wear:$TRACK" true; then
    $SHIP_PHONE && echo "The phone app went up; retry the watch with APPS=wear VERSION_CODE=$NEW_CODE." >&2
    exit 1
  fi
fi

rm -rf "$METADATA"
SHIPPED=()
$SHIP_PHONE && SHIPPED+=("the phone app on $TRACK")
$SHIP_WEAR && SHIPPED+=("the watch app on wear:$TRACK")
printf -v SHIPPED_TEXT '%s and ' "${SHIPPED[@]}"
echo "▸ Done. $NEW_NAME is with Google Play: ${SHIPPED_TEXT% and }."
