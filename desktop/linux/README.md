# Running lpm on a Linux host

lpm runs headless on a Linux server so agents and services keep running when the
laptop closes. A Mac drives it over the peer protocol and its projects appear in
the Mac's sidebar.

The app is not rewritten for this. The host's build is the same app with only its
webview left out: its window's page — the same frontend, with the same tabs,
automations and phone link — runs in Node, drawing nothing. No display, window
manager or GPU is involved.

## What the machine has to be

- **Ubuntu 22.04 or newer** (glibc 2.35+). The published binary is dynamically
  linked, so the Ubuntu it was built on is the floor; below it the app installs
  cleanly and then dies on missing symbols.
- **x86-64.** There is no arm64 host build yet.
- **Node 20 or newer, or a way to fetch it.** The page runs on the machine's own
  Node when it is new enough; otherwise the installer downloads the one the
  release was built with from nodejs.org. A machine that can't reach nodejs.org
  needs Node 20+ installed first.

A machine booted with systemd is the shape this is built around: the app is one
unit. A container — a rented GPU box, a dev sandbox, anything whose PID 1 is a
shell — has nothing to install it into, so the installer runs [the app under a
supervisor](#hosts-with-no-service-manager) instead. Both are the same install
command; it works out which it is looking at.

The glibc check runs before apt touches anything, so a machine that can't run
this says so in one line rather than after a download.

## Install

Download `lpm-host-linux-amd64.tar.gz` from the latest release and run the
installer:

```sh
tar xzf lpm-host-linux-amd64.tar.gz
cd lpm-host
sudo ./install.sh
```

It installs whichever runtime dependencies are missing (`apt`, without upgrading
anything already there), sets up Node (below), puts the binaries in `/opt/lpm`
with the page (`page/`) beside them, links the CLI onto `PATH`, enables the
unit — or the supervisor, on a machine with no service manager — and waits for
the app to answer. The runtime is small: GTK's
libraries, which Tauri links though nothing is drawn, plus `git` and `iproute2`.
Pass `--no-deps` to skip the apt step on a machine where they are already
present — make sure `git` is, since the app shells out to it for diffs and
syncing. Services need nothing installed: they run in lpm's own session daemon,
which is part of the `lpm-desktop` binary.

The page's Node is `/opt/lpm/node/bin/node`. On a machine whose `node` (or
`nodejs`) is 20 or newer, that is a link to it, so upgrading the machine's Node
upgrades lpm's; run the installer again if you later remove it or go below 20.
Elsewhere it is the Node the release was built and tested with, fetched from
nodejs.org and checked against the release's `node.sha256`, and an update
fetches it again only when a release pins a newer one.

On a systemd host it also drops `/etc/needrestart/conf.d/lpm.conf`, which tells
needrestart to leave `lpm.service` alone. Without it, an apt run that touches
the GTK libraries the app links — this installer's, or a later unattended
upgrade — restarts the app in the middle of its agents' work.

The installer does *not* wait for the peer server, because there isn't one yet:
hosting stays off until you pair, below.

A host installed before lpm stopped needing a display also has `lpm-xvfb.service`
and `lpm-wm.service`. The installer disables and removes them on its way through.

It runs as root, which is what a dedicated box usually is. To run it as someone
else, add a drop-in with `User=`, and set `HOME=` and `WorkingDirectory=`
explicitly while you're there — the unit uses `%h`, and for a *system* service
that specifier is the service manager's home (`/root`), not the home of the user
in `User=`. The installer follows whatever the app actually runs as — the running
process first, then the unit's `User=` and `HOME=` — so updates, including the
Mac's *Update lpm there*, keep working on such a host, and the uninstaller cleans
up that account's skills and `~/.lpm` rather than root's.

Building by hand is possible but has a trap worth knowing: the build must go
through the Tauri CLI. In `desktop/frontend`:

```sh
npx tauri build --no-bundle --features headless -- --no-default-features
npm run build:headless    # the page, in dist-headless/
```

Put `dist-headless/` beside the binary as `page/`, and Node 20 or newer as
`node/bin/node` (or on `PATH`). A plain `cargo build --release` produces a binary
that still takes itself for a dev build served from `127.0.0.1`.

## Hosts with no service manager

A container is not a small VM: its PID 1 is whatever the image starts, usually a
shell, and `systemctl` either isn't there or answers "System has not been booted
with systemd". There is nothing to install a unit into. On such a machine the
installer puts `hostctl.sh` in `/opt/lpm`, links it onto `PATH` as `lpm-host`,
and starts the app under it:

```sh
lpm-host start     # the app, detached
lpm-host status    # whether lpm is running here, and where its log is
lpm-host stop      # the app, and nothing else
lpm-host restart
```

It keeps the same lifetimes the unit does. The app is restarted if it dies and
left alone if it exits cleanly (`Restart=on-failure`), and a stop takes down only
the app and its page — the session daemon carrying this machine's services forks
into its own session and scheduled job agents `setsid` away, so neither is in the
supervisor's process group, which is the same split `KillMode=process` gives the
unit.

**Nothing here survives the container restarting.** There is no boot to hook
into, so a restarted container comes back with no lpm on it and the Mac sees a
host that stopped answering. Start it from the image's entrypoint if you want
that handled:

```sh
/opt/lpm/hostctl.sh start && exec sleep infinity   # or whatever the image already runs
```

`hostctl.sh` reads that same `host.env`, so a host set up this way takes its
`SHELL` and anything else you put there from one file, as the unit does. The
installer merges into that file rather than rewriting it — upgrades keep whatever
you set — and owns exactly one line in it, `SHELL`, so re-running the installer is
still how a login shell that was detected wrong gets corrected.

One thing the supervisor sorts out for itself on the way up, which used to be a
host that could never be updated again: **an lpm is running that nothing is
supervising.** A supervisor killed outright leaves the app up with nothing naming
it. `start` and `stop` both find it — by the app's own path — and end it, rather
than reporting that lpm is not running on a machine where it plainly is.

## Pairing

There is no UI to click here, so bring-up runs through the CLI:

```sh
sudo -H lpm pair          # prints an invite for the Mac: + above your projects → Another computer
sudo -H lpm connections   # what this machine hosts, and what it is connected to
```

Both talk to the running app through a socket under *its* home directory, and the
service runs as root — so from a `ubuntu@`-style login they need `sudo`, and `-H`
so `$HOME` moves with it. Without `-H` the CLI looks in the login user's home,
finds nothing, and reports that the app is not running on a host that is running
fine. As root you can drop the `sudo -H`; on a host whose unit runs as another
account, run them as that account. The installer prints the exact command for
the machine it just set up.

`lpm pair` keeps the peer port bound to this machine only. If the Mac reaches the
host through an SSH tunnel (`ssh -L 18766:127.0.0.1:8766 …`), that is what you
want, and it exposes nothing.

To be reachable directly, name the interface:

```sh
lpm pair --bind 100.64.0.5    # e.g. this machine's tailnet address
lpm pair --lan                # every interface
```

Prefer `--bind` on anything with a public IP. `--lan` also answers on the public
interface, leaving the peer port on the open internet guarded only by the pairing
code and the pinned certificate. `lpm connections` shows which address is live.

## Agent skills

The agent skills that teach a coding agent how to drive lpm (`lpm`, `lpm-cli`,
`lpm-config`, `lpm-memory`) are installed here by the app itself, into the service
account's `~/.claude/skills` and `~/.agents/skills`, on every start. They ship
inside the binary, so there is nothing to download and nothing to keep in step by
hand: the first start installs them, and any start that finds them differing from
the copies in the running binary rewrites them. Updating lpm on this machine
therefore updates its skills — the new binary restarts into the same pass.

This is the one thing a host does without being asked, and deliberately: on a Mac
it is a button in Settings → Agents › lpm skills and CLI, and there is no pane in front of anyone
here. A machine that exists to run agents is the last place they should be
missing.

When that isn't enough — a start that failed to write them, or files removed by
hand — the Mac's **+ above your projects → Server → the host's ⋯ menu** has
*Reinstall skills there*, which asks the host to write its own copies again. It
restarts nothing, so unlike *Update lpm there* it costs no running agents. The row says
`skills out of date` when it already knows there is something to fix, and the
entry is hidden while the host is a release behind — there the skills to install
are the ones its next binary carries.

To keep them off this machine, say so where deleting the files cannot — the next
start would only write them back:

```sh
sudo -H touch /root/.lpm/no-agent-skills
```

## Removing lpm

From the Mac: **+ above your projects → Server → the host's ⋯ menu → Remove lpm
from this host**. On the machine itself:

```sh
sudo ./uninstall.sh            # remove the install, keep ~/.lpm
sudo ./uninstall.sh --purge    # also delete the service account's ~/.lpm
```

It undoes what the installer did — units (or the supervisor), binaries, the
`PATH` symlinks, the environment file, the needrestart exclusion — and stops the
services and agents that were running, which the app deliberately does not own
(see below). Your projects and repos are left alone.

`~/.lpm` is kept by default: project configuration, session memory and this
machine's pairing identity live there, so a reinstall picks up where you left off.
`--purge` is the deliberate other choice, and it is not reversible.

## What a restart costs

Agent terminals on the host belong to the app process, so **restarting `lpm.service`
— or `lpm-host restart` — ends every agent running on this machine**, along with
its scrollback. When the Mac reconnects it reopens those terminals and resumes
the Claude Code and Codex conversations they held, but whatever an agent was in
the middle of is interrupted. That is why the unit is `Restart=on-failure` rather
than `always`, and why the container supervisor follows the same rule. A Mac
restarting is fine and reattaches to the live sessions — this is only about
restarting lpm on the host itself.

## When it doesn't come up

```sh
systemctl status lpm                       # lpm-host status, on a container
journalctl -u lpm -n 50                    # the app's log, its page's included
sudo -H lpm status --json                  # windowReady: its page is running
```

The app answers without its page, so `appReachable` alone doesn't say that tabs
can open. The page is a Node process beside the app
(`/opt/lpm/node/bin/node /opt/lpm/page/page.mjs`) whose console goes to the app's
log. When it ends (the kernel out of memory, a fault), the app logs `the page of
the main window ended` and starts it again: at once the first time, then up to a
minute apart if it keeps ending. Terminals keep running through it, and their
output keeps moving. Until the page is back `lpm run` fails with an error, and
automations wait for it.

On a container the app's own output goes to `~/.lpm/logs/host.log` rather than
the journal — the supervisor writes its decisions there too, so a crash loop is
visible as the restarts it is, and so is an unsupervised lpm it stopped on the
way up.

Ask the app, not the port: nothing listens on 8766 until you pair, so a missing
listener on a host you haven't paired yet is the normal state and says nothing
about whether the app is healthy.

Nothing on the host is drawn, terminals included. Their output still reaches
every computer and phone that opens them.

One consequence of the app and the session daemon having separate lifetimes: the
daemon captures its environment when it starts, so editing `/etc/lpm/host.env`
and restarting `lpm` no longer reaches the panes that were already running.
`/opt/lpm/lpm-desktop --stop-sessions` (which stops the services and retires the
daemon) is what picks up the new environment.
