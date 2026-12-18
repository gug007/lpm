#!/bin/sh
# Functional test for hostctl.sh — the supervisor that runs lpm on a machine with
# no service manager. Everything else on a host is covered by the Rust tests;
# this is a shell script standing in for systemd, so it gets its own.
#
#     sh desktop/linux/tests/hostctl-test.sh
#
# The real app is lpm-desktop, which doesn't exist on the Mac this is usually
# written on and isn't what is being tested: the subject is the supervisor's own
# logic — detaching, pid file identity, restart-on-failure, and stopping the app
# without touching the processes that deliberately escaped it. So it is replaced
# with a script that does exactly the observable part, and the test runs
# anywhere. Xvfb and a window manager are faked too, though the supervisor no
# longer runs either: to catch it starting one, and to stand in for the ones an
# earlier version left running.
set -u

HOSTCTL=${HOSTCTL:-$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)/hostctl.sh}
[ -f "$HOSTCTL" ] || { echo "no hostctl.sh at $HOSTCTL" >&2; exit 1; }
ROOT=$(mktemp -d)
BIN=$ROOT/bin
STATE=$ROOT/state
mkdir -p "$BIN" "$STATE" "$ROOT/home" "$ROOT/run"

# The supervisor drops a display it inherits: an SSH session's forwarded one
# would outlive the session in every terminal on the host.
export DISPLAY=localhost:10.0
unset GDK_BACKEND

PASS=0
FAIL=0
ok() { PASS=$((PASS + 1)); echo "  ok   $1"; }
no() { FAIL=$((FAIL + 1)); echo "  FAIL $1"; }
check() { if [ "$2" = "$3" ]; then ok "$1"; else no "$1 (want '$3', got '$2')"; fi; }

# ---- fakes -----------------------------------------------------------------
# An X server, a window manager and the display probe: each notes in x.log that
# it ran, and the two servers then block as the real ones do.
for prog in Xvfb matchbox-window-manager; do
    cat > "$BIN/$prog" <<EOF
#!/bin/sh
echo "$prog \$*" >> "$STATE/x.log"
trap 'exit 0' TERM INT
while :; do sleep 0.2; done
EOF
done
cat > "$BIN/xdpyinfo" <<EOF
#!/bin/sh
echo "xdpyinfo \$*" >> "$STATE/x.log"
exit 1
EOF

# The app: records the environment it was handed, spawns an untracked child that
# stands in for the session daemon, then behaves as $STATE/app-mode says.
cat > "$BIN/lpm-desktop" <<EOF
#!/bin/sh
echo "\$\$" >> "$STATE/app.pids"
{ echo "HOME=\$HOME"; echo "DISPLAY=\${DISPLAY-unset}"; echo "SHELL=\${SHELL:-}";
  echo "GDK=\${GDK_BACKEND-unset}"; echo "PWD=\$PWD";
  echo "DMABUF=\${WEBKIT_DISABLE_DMABUF_RENDERER-unset}";
  echo "GL=\${LIBGL_ALWAYS_SOFTWARE-unset}"; echo "MARK=\${LPM_TEST_MARK:-}"; } > "$STATE/app.env"
if [ ! -f "$STATE/escapee.pid" ]; then
    # Stands in for the session daemon: started by the app, not tracked by the
    # supervisor, and expected to outlive the stop.
    sh -c 'echo \$\$ > "'"$STATE"'/escapee.pid"; while :; do sleep 0.2; done' &
fi
mode=\$(cat "$STATE/app-mode" 2>/dev/null || echo stay)
case "\$mode" in
    stay) trap 'exit 143' TERM INT; while :; do sleep 0.2; done ;;
    crash) sleep 0.2; exit 7 ;;
    clean) sleep 0.2; exit 0 ;;
esac
EOF

chmod +x "$BIN"/*

# ---- harness ---------------------------------------------------------------
PATH="$BIN:$PATH"
export PATH
printf 'SHELL=/bin/from-env-file\nLPM_TEST_MARK=env-file\n' > "$ROOT/host.env"

ctl() {
    LPM_PREFIX="$BIN" LPM_HOME="$ROOT/home" LPM_APP="$BIN/lpm-desktop" \
        LPM_RUN_DIR="$ROOT/run" LPM_LOG_DIR="$ROOT/logs" \
        LPM_ENV_FILE="$ROOT/host.env" LPM_RESTART_SEC=1 LPM_STOP_WAIT=5 \
        sh "$HOSTCTL" "$@"
}
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
pidof_file() { cat "$1" 2>/dev/null; }

# Started the way a leftover ends up: its parent already gone, so init reaps it
# once it is stopped. As a child of this shell it would linger as a zombie, and a
# zombie still answers kill -0. Prints its pid.
orphan() { # pid-file, program, args...
    f=$1
    shift
    sh -c '"$@" >/dev/null 2>&1 & echo $! > "$0"' "$f" "$@"
    cat "$f"
}

wait_for() { # predicate-command, seconds
    i=0
    while [ "$i" -lt $((${2} * 10)) ]; do
        eval "$1" && return 0
        sleep 0.1
        i=$((i + 1))
    done
    return 1
}

echo "== start =="
ctl start > "$ROOT/out" 2>&1
grep -q "is starting here" "$ROOT/out" && ok "start reports the pid" || no "start output: $(cat "$ROOT/out")"
wait_for '[ -s "$ROOT/run/host.pid" ]' 5 && ok "pid file written" || no "no pid file"
SUP=$(sed -n 1p "$ROOT/run/host.pid")
alive "$SUP" && ok "supervisor is alive" || no "supervisor died"
wait_for '[ -s "$STATE/app.pids" ]' 10 && ok "app started" || no "app never started"
APP=$(sed -n 1p "$STATE/app.pids")

echo "== environment handed to the app =="
val() { sed -n "s/^$1=//p" "$STATE/app.env"; }
check "HOME is the service home" "$(val HOME)" "$ROOT/home"
check "no DISPLAY is set for it, not even the caller's" "$(val DISPLAY)" "unset"
check "nor a GDK_BACKEND" "$(val GDK)" "unset"
check "host.env is exported, not just sourced" "$(val SHELL)" "/bin/from-env-file"
check "extra host.env keys reach the app" "$(val MARK)" "env-file"
check "working directory is the service home" "$(val PWD)" "$ROOT/home"
check "no webview settings: there is no webview" "$(val DMABUF)" "unset"
check "terminals keep the machine's own OpenGL" "$(val GL)" "unset"

echo "== status / double start =="
ctl status > "$ROOT/out" 2>&1
check "status exit code while running" "$?" "0"
grep -q "is running here" "$ROOT/out" && ok "status says running" || no "status: $(cat "$ROOT/out")"
ctl start > "$ROOT/out" 2>&1
grep -q "already running" "$ROOT/out" && ok "second start is a no-op" || no "start twice: $(cat "$ROOT/out")"
check "still one supervisor" "$(sed -n 1p "$ROOT/run/host.pid")" "$SUP"

echo "== restart on failure =="
echo crash > "$STATE/app-mode"
kill -TERM "$APP" 2>/dev/null
wait_for '[ "$(wc -l < "$STATE/app.pids" | tr -d " ")" -ge 3 ]' 20 &&
    ok "a crashing app is restarted, repeatedly" || no "no restart loop ($(wc -l < "$STATE/app.pids") starts)"
alive "$SUP" && ok "supervisor survives the crash loop" || no "supervisor died with the app"

echo "== stop =="
echo stay > "$STATE/app-mode"
wait_for '[ -s "$STATE/app.pids" ] && kill -0 $(tail -n 1 "$STATE/app.pids") 2>/dev/null' 10
APP=$(tail -n 1 "$STATE/app.pids")
ESCAPEE=$(pidof_file "$STATE/escapee.pid")
ctl stop > "$ROOT/out" 2>&1
grep -q "stopped here" "$ROOT/out" && ok "stop reports it stopped" || no "stop: $(cat "$ROOT/out")"
alive "$SUP" && no "supervisor still alive after stop" || ok "supervisor is gone"
alive "$APP" && no "app still alive after stop" || ok "app is gone"
alive "$ESCAPEE" && ok "a process the app detached survives (session daemon, agents)" ||
    no "stop killed a detached process it does not own"
[ -f "$ROOT/run/host.pid" ] && no "pid file left behind" || ok "pid file removed"
ctl status > "$ROOT/out" 2>&1
check "status exit code while stopped" "$?" "3"
ctl stop > "$ROOT/out" 2>&1
grep -q "not running" "$ROOT/out" && ok "stopping twice is safe" || no "second stop: $(cat "$ROOT/out")"
kill -KILL "$ESCAPEE" 2>/dev/null

echo "== clean exit is not restarted =="
echo clean > "$STATE/app-mode"
: > "$STATE/app.pids"
ctl start > /dev/null 2>&1
SUP=$(sed -n 1p "$ROOT/run/host.pid" 2>/dev/null)
wait_for '! kill -0 '"$SUP"' 2>/dev/null' 10 && ok "supervisor exits when the app exits 0" ||
    no "supervisor kept restarting a clean exit"
[ -f "$ROOT/run/host.pid" ] && no "pid file left behind after a clean exit" || ok "pid file removed on clean exit"
check "exactly one app start" "$(wc -l < "$STATE/app.pids" | tr -d ' ')" "1"

echo "== the app alone =="
# Its page runs in Node beside it, so nothing above — a start, a crash and its
# restart, a clean exit — brought up anything for it to draw into.
[ -s "$STATE/x.log" ] && no "it ran: $(cat "$STATE/x.log")" ||
    ok "no X server, window manager or display probe was run"

echo "== a pid file naming somebody else =="
echo stay > "$STATE/app-mode"
sh -c 'trap "" TERM; while :; do sleep 5; done' &
STRANGER=$!
printf '%s\n%s\n' "$STRANGER" "/bin/sh $HOSTCTL supervise" > "$ROOT/run/host.pid"
ctl status > "$ROOT/out" 2>&1
grep -q "not running" "$ROOT/out" && ok "a pid whose command line differs is not ours" ||
    no "status trusted a stale pid file: $(cat "$ROOT/out")"
ctl stop > "$ROOT/out" 2>&1
alive "$STRANGER" && ok "stop leaves a stranger alone" || no "stop killed an unrelated process"
kill -KILL "$STRANGER" 2>/dev/null

echo "== an lpm nothing is supervising =="
# The supervisor killed outright, which is how a container ends up with the app
# running and nothing on the machine naming it.
echo stay > "$STATE/app-mode"
: > "$STATE/app.pids"
ctl start > /dev/null 2>&1
wait_for '[ -s "$STATE/app.pids" ]' 10
SUP=$(sed -n 1p "$ROOT/run/host.pid")
ORPHAN=$(tail -n 1 "$STATE/app.pids")
kill -KILL "$SUP" 2>/dev/null
# Somebody else's X server and window manager, on the display the old
# supervisor used by default. This pid file has no display= line, so nothing
# says they were ever lpm's.
THEIRX=$(orphan "$STATE/theirx.pid" "$BIN/Xvfb" :99)
THEIRWM=$(orphan "$STATE/theirwm.pid" "$BIN/matchbox-window-manager")
rm -f "$STATE/app.env"
ctl start > "$ROOT/out" 2>&1
check "start exit code with an orphaned app" "$?" "0"
wait_for '! kill -0 '"$ORPHAN"' 2>/dev/null' 15 && ok "the unsupervised app is stopped" ||
    no "a second app was started alongside the first"
wait_for '[ "$(wc -l < "$STATE/app.pids" | tr -d " ")" -ge 2 ]' 10 &&
    ok "a supervised app takes its place" || no "nothing came back: $(cat "$ROOT/out")"
grep -q "unsupervised" "$ROOT/logs/host.log" && ok "the log says what it found" ||
    no "log: $(tail -n 5 "$ROOT/logs/host.log" 2>/dev/null)"
alive "$THEIRX" && ok "an X server that isn't lpm's is left alone" || no "start stopped somebody else's X server"
alive "$THEIRWM" && ok "and so is a window manager" || no "start stopped somebody else's window manager"
ctl stop > /dev/null 2>&1
kill -TERM "$THEIRX" "$THEIRWM" 2>/dev/null

echo "== stop reaches one too =="
: > "$STATE/app.pids"
ctl start > /dev/null 2>&1
wait_for '[ -s "$STATE/app.pids" ]' 10
SUP=$(sed -n 1p "$ROOT/run/host.pid")
ORPHAN=$(tail -n 1 "$STATE/app.pids")
kill -KILL "$SUP" 2>/dev/null
ctl stop > "$ROOT/out" 2>&1
grep -q "unsupervised" "$ROOT/out" && ok "stop says what it actually found" ||
    no "stop: $(cat "$ROOT/out")"
wait_for '! kill -0 '"$ORPHAN"' 2>/dev/null' 15 && ok "and stops it" ||
    no "stop reported an lpm it did not stop"
ctl stop > "$ROOT/out" 2>&1
grep -q "not running" "$ROOT/out" && ok "with nothing left, it says so" || no "stop: $(cat "$ROOT/out")"

echo "== a display an earlier version left running =="
# The supervisor before this one ran an X server and a window manager beside the
# app, and one killed outright left all three up. Its pid file, with the
# display=:N line only it wrote, is what says they are lpm's — and nothing says
# that of an X server on another display.
old_stack() {
    : > "$STATE/app.pids"
    ctl start > /dev/null 2>&1
    wait_for '[ -s "$STATE/app.pids" ]' 10
    kill -KILL "$(sed -n 1p "$ROOT/run/host.pid")" 2>/dev/null
    printf 'display=:77\n' >> "$ROOT/run/host.pid"
    ORPHAN=$(tail -n 1 "$STATE/app.pids")
    OLDX=$(orphan "$STATE/oldx.pid" "$BIN/Xvfb" :77 -screen 0 1400x900x24 -nolisten tcp)
    OLDWM=$(orphan "$STATE/oldwm.pid" "$BIN/matchbox-window-manager" -use_titlebar no)
}
echo stay > "$STATE/app-mode"
OTHERX=$(orphan "$STATE/otherx.pid" "$BIN/Xvfb" :78)
for cmd in restart start; do
    old_stack
    ctl "$cmd" > "$ROOT/out" 2>&1
    check "$cmd exit code" "$?" "0"
    alive "$ORPHAN" && no "$cmd left the old app running" || ok "$cmd stops the old app"
    alive "$OLDX" && no "$cmd left its X server running" || ok "and its X server"
    alive "$OLDWM" && no "$cmd left its window manager running" || ok "and its window manager"
    alive "$OTHERX" && ok "an X server on another display is left alone" ||
        no "$cmd stopped somebody else's X server"
    wait_for 'A=$(tail -n 1 "$STATE/app.pids"); [ "$A" != "'"$ORPHAN"'" ] && kill -0 "$A" 2>/dev/null' 10 &&
        ok "a supervised app comes up" || no "no app after $cmd: $(cat "$ROOT/out")"
    grep -q '^display=' "$ROOT/run/host.pid" 2>/dev/null && no "the new pid file names a display" ||
        ok "the new pid file has no display= line, so this happens once"
    ctl stop > /dev/null 2>&1
done
kill -TERM "$OTHERX" 2>/dev/null

echo "== a missing app binary =="
LPM_PREFIX="$BIN" LPM_HOME="$ROOT/home" LPM_APP="$BIN/not-installed" \
    LPM_RUN_DIR="$ROOT/run" LPM_LOG_DIR="$ROOT/logs" sh "$HOSTCTL" start > "$ROOT/out" 2>&1
check "start fails when the app is not installed" "$?" "1"
grep -q "not there" "$ROOT/out" && ok "and says which file is missing" || no "out: $(cat "$ROOT/out")"

echo "== restart (what the installer runs on every upgrade) =="
echo stay > "$STATE/app-mode"
: > "$STATE/app.pids"
ctl start > /dev/null 2>&1
wait_for '[ -s "$STATE/app.pids" ]' 10
SUP1=$(sed -n 1p "$ROOT/run/host.pid")
APP1=$(tail -n 1 "$STATE/app.pids")
ctl restart > "$ROOT/out" 2>&1
check "restart exit code" "$?" "0"
wait_for '[ "$(wc -l < "$STATE/app.pids" | tr -d " ")" -ge 2 ]' 10 &&
    ok "restart starts the app again" || no "app never came back: $(cat "$ROOT/out")"
SUP2=$(sed -n 1p "$ROOT/run/host.pid")
[ "$SUP2" != "$SUP1" ] && ok "restart replaces the supervisor" || no "same supervisor after restart"
alive "$SUP1" && no "the old supervisor is still running" || ok "the old supervisor is gone"
alive "$APP1" && no "the old app is still running" || ok "the old app is gone"
ctl restart > "$ROOT/out" 2>&1
check "restart from stopped is also fine" "$?" "0"
ctl stop > /dev/null 2>&1

echo "== host.env configures the supervisor itself =="
# The file is read before the settings are worked out, so it can move the pid
# file — and every later command has to agree about where that is. Read it only
# inside the supervisor and `stop` would look in one place while `start` wrote to
# another, on a host where nobody can see either.
printf 'LPM_RUN_DIR=%s\n' "$ROOT/run2" >> "$ROOT/host.env"
echo stay > "$STATE/app-mode"
ctl start > "$ROOT/out" 2>&1
check "start exit code with a relocated pid file" "$?" "0"
[ -s "$ROOT/run2/host.pid" ] && ok "host.env wins over the caller's environment" ||
    no "pid file is not where host.env put it"
[ -f "$ROOT/run/host.pid" ] && no "a second pid file was left in the old place" || ok "and only there"
ctl status > /dev/null 2>&1
check "status agrees where to look" "$?" "0"
ctl stop > "$ROOT/out" 2>&1
grep -q "stopped here" "$ROOT/out" && ok "stop agrees too" || no "stop: $(cat "$ROOT/out")"
sed -i.bak '/LPM_RUN_DIR/d' "$ROOT/host.env"

echo "== usage =="
ctl > "$ROOT/out" 2>&1
check "no command is a usage error" "$?" "2"
ctl bogus > "$ROOT/out" 2>&1
check "an unknown command is a usage error" "$?" "2"

pkill -P $$ >/dev/null 2>&1
rm -rf "$ROOT"
echo
echo "passed $PASS, failed $FAIL"
[ "$FAIL" -eq 0 ]
