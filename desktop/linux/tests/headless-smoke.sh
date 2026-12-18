#!/bin/sh
# Runs the host build of lpm the way a server runs it — no display, no window
# manager, nobody at it — and checks what a Mac that drives it relies on: the
# app answers, services run, a terminal tab's output keeps flowing whether its
# tab is in front or not, and the work survives the page ending and the app
# restarting.
#
#     headless-smoke.sh APP PAGE_DIR LPM_CLI
#
# APP is a `--no-default-features --features headless` build of lpm-desktop,
# PAGE_DIR the page built by `npm run build:headless` (dist-headless), LPM_CLI
# the `lpm` binary. Node 20 or newer has to be on PATH. Everything runs under a
# throwaway HOME, which is removed afterwards with every process that carries it.
set -u

APP=${1:-}
PAGE=${2:-}
CLI=${3:-}
[ -x "$APP" ] && [ -f "$PAGE/page.mjs" ] && [ -x "$CLI" ] || {
    echo "usage: $0 APP PAGE_DIR LPM_CLI" >&2
    exit 2
}
NODE=$(command -v node) || { echo "node is not on PATH" >&2; exit 2; }
APP=$(cd -- "$(dirname -- "$APP")" && pwd)/$(basename -- "$APP")
CLI=$(cd -- "$(dirname -- "$CLI")" && pwd)/$(basename -- "$CLI")
PAGE=$(cd -- "$PAGE" && pwd)
PORT=${LPM_SMOKE_PORT:-38431}

WORK=$(mktemp -d)
H=$WORK/home
PROJ=$WORK/demo
LOG=$WORK/app.log
mkdir -p "$H/.lpm/projects" "$PROJ"
PASS=0
FAIL=0

ok() { PASS=$((PASS + 1)); echo "  ok   $1"; }
no() { FAIL=$((FAIL + 1)); echo "  FAIL $1"; }

# $1 seconds, then the condition.
wait_for() {
    n=$(($1 * 5))
    shift
    while [ "$n" -gt 0 ]; do
        eval "$1" && return 0
        sleep 0.2
        n=$((n - 1))
    done
    return 1
}

app_env() {
    env -i HOME="$H" USER="$(id -un)" LOGNAME="$(id -un)" PATH=/usr/local/bin:/usr/bin:/bin \
        SHELL=/bin/sh LANG=C.UTF-8 LPM_PAGE_DIR="$PAGE" LPM_PAGE_NODE="$NODE" "$@"
}

# A debug build answers on lpm-dev.sock, a release one on lpm.sock.
socket() {
    for s in "$H/.lpm/lpm.sock" "$H/.lpm/lpm-dev.sock"; do
        [ -S "$s" ] && { echo "$s"; return 0; }
    done
    return 1
}

lpm() { app_env LPM_SOCKET_PATH="$(socket)" "$CLI" "$@"; }

# Every process this test started carries its HOME.
pids_of() {
    for p in /proc/[0-9]*; do
        pid=${p#/proc/}
        [ "$pid" = "$$" ] && continue
        tr '\0' '\n' 2>/dev/null < "$p/environ" | grep -qxF "HOME=$H" || continue
        cmd=$(tr '\0' ' ' 2>/dev/null < "$p/cmdline")
        case "$1" in
            app) [ "$cmd" = "$APP " ] && echo "$pid" ;;
            page) case "$cmd" in "$NODE "*page.mjs*) echo "$pid" ;; esac ;;
            all) echo "$pid" ;;
        esac
    done
}

cleanup() {
    rc=$?
    trap - EXIT INT TERM
    app_env timeout 30 "$APP" --stop-sessions >/dev/null 2>&1
    for sig in TERM KILL; do
        for pid in $(pids_of all); do kill "-$sig" "$pid" 2>/dev/null; done
        sleep 1
    done
    if [ "$FAIL" -gt 0 ] || [ "$rc" -ne 0 ]; then
        echo "----- app log"
        tail -n 80 "$LOG"
    fi
    rm -rf "$WORK"
    echo
    echo "passed $PASS, failed $FAIL"
    [ "$FAIL" -eq 0 ] && [ "$rc" -eq 0 ]
    exit $?
}
trap cleanup EXIT
trap 'exit 1' INT TERM

start_app() {
    app_env setsid "$APP" >>"$LOG" 2>&1 </dev/null &
    wait_for 60 'socket >/dev/null && lpm connections >/dev/null 2>&1'
}

tabs() {
    python3 -c 'import json,sys
try:
    d = json.load(open(sys.argv[1]))["projects"]["demo"]["panes"]
except Exception:
    print(""); sys.exit()
def walk(n):
    if n.get("kind") == "leaf":
        return [t.get("keptId") or t.get("id") or "" for t in n.get("tabs", [])]
    return [i for c in n.get("children", []) for i in walk(c)]
print(" ".join(walk(d)))' "$H/.lpm/terminals.json"
}

cat > "$H/.lpm/projects/demo.yml" <<EOF
name: demo
root: $PROJ
services:
  web:
    cmd: python3 -m http.server $PORT --bind 127.0.0.1
    port: $PORT
EOF

echo "== the app, with no display =="
if start_app; then
    ok "the app answers its CLI"
else
    no "the app never answered"
    exit 1
fi
[ -n "$(pids_of page)" ] && ok "its page runs in Node" || no "no page process"
wait_for 30 'grep -q "Application bootstrap completed" "$LOG"' && ok "the page started the app's frontend" ||
    no "the page never finished starting"

echo "== services =="
lpm start demo >/dev/null 2>&1
wait_for 30 '[ "$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/")" = 200 ]' &&
    ok "a service starts and answers" || no "the service never answered on $PORT"

echo "== terminal tabs =="
# Well past the 100K characters a terminal may have in flight unacknowledged:
# a page that never acknowledged output would hold the program at the first.
lpm run -p demo --command "seq 1 300000; touch $WORK/flowed; exec sh" >/dev/null &&
    ok "a tab opens" || no "lpm run failed"
wait_for 60 '[ -f "$WORK/flowed" ]' && ok "its output flows" || no "the tab's program stalled on its output"

lpm run -p demo --command "sleep 3; seq 1 300000; touch $WORK/behind; exec sh" >/dev/null
lpm run -p demo --command "echo in front; exec sh" >/dev/null
wait_for 60 '[ -f "$WORK/behind" ]' && ok "a tab behind another keeps flowing" ||
    no "a tab behind another stalled on its output"
wait_for 15 '[ "$(tabs | wc -w)" -ge 3 ]' && ok "the tabs are saved" || no "saved tabs: '$(tabs)'"

lpm run -p demo --command "while :; do date +%s > $WORK/tick; seq 1 5000; sleep 0.2; done" >/dev/null
wait_for 15 '[ -f "$WORK/tick" ]' || no "the busy tab never started"
ticking() {
    t=$(cat "$WORK/tick" 2>/dev/null)
    sleep 2
    [ "$(cat "$WORK/tick" 2>/dev/null)" != "$t" ]
}

echo "== the page ending =="
before=$(pids_of page)
for pid in $before; do kill -9 "$pid"; done
wait_for 30 '[ -n "$(pids_of page)" ] && [ "$(pids_of page)" != "$before" ]' &&
    ok "the page is started again" || no "the page never came back"
sleep 3
ticking && ok "a busy tab keeps running through it" || no "a busy tab stalled when the page ended"
lpm run -p demo --command "echo after; exec sh" >/dev/null && ok "and tabs open after it" ||
    no "lpm run failed after the page came back"

echo "== the app restarting =="
saved=$(tabs)
for pid in $(pids_of app); do kill "$pid"; done
wait_for 20 '[ -z "$(pids_of app)" ]' || no "the app did not stop"
ticking && ok "a busy tab runs on without the app" || no "the busy tab stopped with the app"
if start_app; then
    ok "the app comes back"
else
    no "the app never answered after a restart"
    exit 1
fi
sleep 3
ticking && ok "the busy tab still runs" || no "the busy tab stalled after the restart"
lpm run -p demo --command "echo restarted; exec sh" >/dev/null
kept() {
    now=" $(tabs) "
    for id in $saved; do
        case "$now" in *" $id "*) ;; *) return 1 ;; esac
    done
}
wait_for 15 kept && ok "the tabs come back as they were" || no "saved before '$saved', after '$(tabs)'"
