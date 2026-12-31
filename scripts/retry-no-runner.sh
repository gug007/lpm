#!/usr/bin/env bash
# Reruns a release's failed jobs while GitHub has no machine free for some of
# them, waiting longer each time. It stops when the release failed on its own,
# the run was cancelled, someone else reran it, or a newer release replaces it:
# publishing the older one late would make it the latest.
#
#   GITHUB_REPOSITORY=owner/repo scripts/retry-no-runner.sh RUN_ID
set -euo pipefail

run_id=${1:?usage: retry-no-runner.sh RUN_ID}
repo="repos/${GITHUB_REPOSITORY:?}"
run="$repo/actions/runs/$run_id"
wait_minutes=(5 15 30 45 60)
# Machines run short during GitHub's outages, when its API fails too, so a call
# is tried for about an hour.
api_pauses=(30 60 120 300 600 600 900 900)
# Nothing is published without these jobs. release.yml lets the others fail.
required='^(build \(.*\)|build-linux|release)$'

api() {
  local out pause
  for pause in "${api_pauses[@]}"; do
    if out=$(gh api "$@"); then
      printf '%s\n' "$out"
      return 0
    fi
    sleep "$pause"
  done
  echo "::error::GitHub's API kept failing: $*" >&2
  return 1
}

read_run() {
  local state
  state=$(api "$run" --jq '"\(.run_attempt) \(.status) \(.conclusion) \(.triggering_actor.login)"') || exit 1
  read -r latest status conclusion actor <<<"$state"
}

# As release.yml's "Resolve channel" reads it. A deleted tag has none.
channel() {
  local object message=""
  object=$(api "$repo/git/matching-refs/tags/$1" --jq \
    ".[] | select(.ref == \"refs/tags/$1\") | \"\(.object.type) \(.object.sha)\"") || return 1
  [ -n "$object" ] || return 0
  if [ "${object% *}" = tag ]; then
    message=$(api "$repo/git/tags/${object#* }" --jq .message) || return 1
  fi
  case "$message" in
    beta*) echo beta ;;
    *) echo stable ;;
  esac
}

# A beta never becomes the latest release, so it only replaces another beta.
find_newer_release() {
  local tags tag kind
  tags=$(api "$repo/actions/workflows/$workflow/runs?event=push&per_page=20" --jq \
    ".workflow_runs[] | select(.run_number > $number) | .head_branch") || exit 1
  for tag in $tags; do
    kind=$(channel "$tag") || exit 1
    if [ "$kind" = stable ] || [ "$kind$own_channel" = betabeta ]; then
      newer=$tag
      return 0
    fi
  done
  return 1
}

stop_if_replaced() {
  if find_newer_release; then
    echo "$newer replaces this release."
    exit 0
  fi
}

stop_if_someone_reran() {
  if [ "$latest" != "$attempt" ]; then
    echo "Someone else reran it, so attempt $latest is theirs."
    exit 0
  fi
}

# True when a job got no machine and no job the release needs failed on its own.
lacked_machines() {
  local jobs id name lacked result=1
  jobs=$(api "$run/jobs?per_page=100" --jq \
    '.jobs[] | select(.conclusion != "success" and .conclusion != "skipped") | "\(.id) \(.name)"') || exit 1
  while read -r id name; do
    [ -n "$id" ] || continue
    lacked=$(api "$repo/check-runs/$id/annotations" --jq \
      'any(.[]; .message | contains("not acquired by Runner"))') || exit 1
    if [ "$lacked" = true ]; then
      result=0
    elif [[ $name =~ $required ]]; then
      return 1
    fi
  done <<<"$jobs"
  return "$result"
}

stop_unless_retryable() {
  case "$conclusion" in
    success | cancelled)
      echo "Attempt $attempt ended as: $conclusion."
      exit 0
      ;;
  esac
  if ! lacked_machines; then
    echo "Attempt $attempt failed on its own, not for want of a machine."
    exit 0
  fi
  stop_if_replaced
}

# GitHub can start the rerun and still answer with an error, and it refuses a
# second request while the first runs.
rerun() {
  local pause
  for pause in "${api_pauses[@]}"; do
    if gh api -X POST "$run/rerun-failed-jobs" >/dev/null; then
      attempt=$((attempt + 1))
      return 0
    fi
    sleep "$pause"
    read_run
    if [ "$latest" -gt "$attempt" ] && [ "$actor" = 'github-actions[bot]' ]; then
      attempt=$latest
      return 0
    fi
    stop_if_someone_reran
  done
  echo "::error::GitHub kept refusing to rerun the failed jobs."
  exit 1
}

cancel_if_replaced() {
  local publishing
  find_newer_release || return 0
  publishing=$(api "$run/jobs?per_page=100" --jq \
    'any(.jobs[]; (.name | startswith("release")) and .status == "in_progress")') || exit 1
  [ "$publishing" = false ] || return 0
  echo "$newer replaces this release, so attempt $attempt is cancelled."
  gh api -X POST "$run/cancel" >/dev/null
  exit 0
}

wait_for_attempt() {
  while true; do
    sleep 60
    read_run
    # The rerun can take a moment to show.
    [ "$latest" -ge "$attempt" ] || continue
    stop_if_someone_reran
    [ "$status" != completed ] || return 0
    cancel_if_replaced
  done
}

read_run
attempt=$latest
details=$(api "$run" --jq '"\(.workflow_id) \(.run_number) \(.head_branch)"')
read -r workflow number own_tag <<<"$details"
own_channel=$(channel "$own_tag")

for minutes in "${wait_minutes[@]}"; do
  stop_unless_retryable
  echo "Attempt $attempt got no machine. Rerunning in $minutes minutes."
  sleep $((minutes * 60))
  read_run
  stop_if_someone_reran
  stop_if_replaced
  rerun
  wait_for_attempt
done

stop_unless_retryable
echo "::error::Still no machine after ${#wait_minutes[@]} reruns. Rerun the failed jobs once GitHub has some."
exit 1
