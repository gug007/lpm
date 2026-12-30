# Projects, services, and profiles

Read this reference for project creation, identity, services, dependencies, profiles, duplicates, and linked Git worktrees.

- [Project files](#project-files)
- [Claude account](#claude-account)
- [Auto pull](#auto-pull)
- [Services](#services)
- [Profiles](#profiles)
- [Duplicate projects](#duplicate-projects)
- [Project detection](#project-detection)

## Project files

Personal projects live at `~/.lpm/projects/<name>.yml`:

```yaml
name: myapp
root: ~/Projects/myapp
label: My Application

services:
  web: npm run dev
```

| Field | Meaning |
|---|---|
| `name` | Optional identifier; defaults to the filename stem. Reject empty names, path separators, `.`, `..`, and `global`. |
| `root` | Local project root. Set this or `ssh`, never both. |
| `label` | Optional display name. |
| `about` | The project's About: a few lines on what it's for, written by the app or `lpm about`. Keep it as returned unless the user asks to change it. |
| `parent_name` | Existing project inherited by a duplicate. |
| `worktree` | Set to `true` only for a linked Git worktree duplicate created by lpm; requires `parent_name`. |
| `worktree_branch` | Written by lpm for a worktree started from an issue: the branch it made, deleted with the worktree. Keep it as returned; do not author it. |
| `worktreeFiles` | `copy` and `link` lists of git-ignored files (`.env`, local keys) that each new worktree of this project brings; see [Duplicate projects](#duplicate-projects). |
| `claudeAccount` | Claude account id that this project's terminals, actions, and AI features always run as; see [Claude account](#claude-account). |
| `claudeAccounts` | Ordered Claude account ids that new sessions take turns on; see [Claude account](#claude-account). |
| `codexAccount` | Codex account id that this project's new Codex sessions run as; see [Codex account](#codex-account). |
| `autoPull` | `true` or `false`: whether the app fast-forwards this project from origin by itself; omit to follow the parent or the Settings mode. See [Auto pull](#auto-pull). |
| `copyPorts` | On an original: `true` (or a step such as `10`) gives each copy and worktree its own ports, so they run side by side; omit for copies on the original's ports. See [Ports in copies](#ports-in-copies). |
| `copySlot` | Written by lpm in each copy: which of the original's copies it is, for its ports. Keep it as returned; do not author it. |
| `copySetup` | On an original: a command run in each new copy and worktree once it's made, before anything starts in it. See [Setup and cleanup scripts for copies](#setup-and-cleanup-scripts-for-copies). |
| `copyCleanup` | On an original: a command run in a copy or worktree just before it's deleted. |
| `copyScripts` | `false`, written by lpm in a copy of a pull request from a fork: neither script runs in it. Keep it as returned; do not author it. |
| `work_status` | Status badge written by the app's status menu. Keep it as returned; do not author it. |
| `terminal` | `shell`: what this project's plain terminals open in on this computer; see [Terminal shell](#terminal-shell). |
| `extends` | Bare template names whose actions sit under this file's; see `sharing.md`. |
| `services` | Long-running commands. |
| `actions` | One-shot commands and buttons. |
| `terminals` | Deprecated alias for `actions` with `type: terminal`; still supported. |
| `profiles` | Named service subsets. |
| `zones` | Framed groups of header or footer buttons; see `zones.md`. |

A project needs at least one service after layering (its own or from the repo `.lpm.yml`), unless it is a duplicate.

## Claude account

`claudeAccount` pins the project to a Claude Code account added in lpm Settings → Accounts & usage. Processes the project starts get `CLAUDE_CONFIG_DIR` pointing at that account's own config directory, so its login stays separate while settings, memory, and skills stay shared.

```yaml
claudeAccount: work
```

- The value is an account id from Settings: letters, digits, `-`, or `_`. An id that no longer exists falls back to the main login.
- Set `claudeAccount: ""` to always use the main login.
- Omit both keys to use the main accounts from Settings (just the main login unless switching is turned on there).
- `claudeAccounts` lists up to three ids (`default` is the main login). When switching is on in Settings, each new session starts on the first listed account under 90% of its 5-hour and weekly limits; the project never uses accounts outside its list. `claudeAccount` wins when both are set.

```yaml
claudeAccounts: [work, side]
```

- A duplicate without either key follows its parent's choice; `claudeAccounts: []` in its own file means the main accounts instead.
- SSH projects ignore both; the remote host has its own login.
- A duplicate's own file can only be changed in the app (the project's account menu), because `--layer project` targets the parent's file.

## Codex account

`codexAccount` sets the Codex login a project uses, from the accounts added in lpm Settings → Accounts & usage. Processes the project starts get `CODEX_HOME` pointing at that account's own folder, so its login and conversations stay separate while settings, `AGENTS.md`, prompts, and skills stay shared.

```yaml
codexAccount: work
```

- The value is an account id from Settings: letters, digits, `-`, or `_`. An id that no longer exists falls back to the main login.
- Set `codexAccount: ""` to always use the main login. Omit it to follow the parent (for a duplicate), then the main login.
- A resumed conversation runs on the account it began on, whatever the project is set to.
- SSH projects ignore it; the remote host has its own login.
- There is no list to take turns on: `claudeAccounts` has no Codex equivalent.

Use short lowercase hyphenated keys such as `web`, `api-worker`, and `db-migrate`.

## Auto pull

The app fetches every project's origin in the background. Settings › Git › Auto pull picks the mode: Off, Chosen (only projects set to on), or All (every project not set to off). `autoPull` decides for one project:

```yaml
autoPull: true
```

- Mode Off: nothing pulls, whatever the key says.
- Otherwise the project's own `autoPull` wins; a duplicate or worktree without one follows its parent's; then Chosen means off and All means on.
- The app only fast-forwards a branch that tracks origin and is behind it, with no unpushed commits, no uncommitted changes to tracked files, no merge or rebase in progress, and no agent working in the project. A pull can be undone from the app.
- When origin moves in one project (a push from lpm or a terminal, or a fetch), the app fetches the other copies of that repository on that branch, here and on connected computers, so the ones set to auto pull catch up within seconds rather than at their next background check.
- Set or clear it with `lpm auto-pull <project> --set on|off|default` (see `lpm-cli`; needs the app running). The app writes the project's own file, so it also works on a duplicate, where `--layer project` would write the parent's.

## Terminal shell

New plain terminals open in the login shell unless Settings › Terminal › Shell picks another. A project can pick its own, in its project file only (never `.lpm.yml`, since the shell is this computer's):

```yaml
terminal:
  shell: fish
```

- `shell` is a name or a path: `zsh`, `bash`, `fish`, `nu`, `/opt/homebrew/bin/fish`; on Windows `pwsh`, `powershell`, `cmd`, `bash` (Git Bash), or `wsl` (the default distro; `wsl:Ubuntu` names one).
- It changes plain terminals only. Services, actions, and agent tabs keep the login shell, so commands stay portable.
- A shell this computer doesn't have opens the login shell. A duplicate without its own `terminal` uses its parent's.
- An SSH project's terminals run the server's login shell, so the key does nothing there.

## Services

Use a string when only a command is needed:

```yaml
services:
  web: npm run dev
```

Use the full form for options:

```yaml
services:
  db: docker compose up postgres
  api:
    cmd: go run ./cmd/server
    cwd: ./backend
    port: 8080
    portConflict: ask
    dependsOn: [db]
    ready: port
    env:
      DATABASE_URL: postgres://localhost/myapp
```

| Field | Type | Rule |
|---|---|---|
| `cmd` | string | Required and non-empty in every service entry, including one that overrides a repo service. |
| `cmdMacos`, `cmdLinux`, `cmdWindows` | string | Runs in place of `cmd` when lpm runs on that system; a system without one runs `cmd`. `cmd_macos`, `cmd_linux` and `cmd_windows` are also accepted. |
| `cwd` | string | Relative to `root`, `~`-expanded, or absolute. Must exist for local projects. |
| `port` | integer | Single listening port from 0 to 65535; nonzero ports must be unique across services. lpm checks it and reads it but doesn't pass it to the command, unless the original sets `copyPorts` (see [Ports in copies](#ports-in-copies)). |
| `portConflict` | string | `ask`, `free`, or `fail`; defaults to `ask`. |
| `env` | string map | Environment variables. A value can name where a secret is kept instead of holding it; see [Secrets](#secrets). |
| `dependsOn` | string list | Services that start first. `depends_on` is also accepted, but never both on one service. In a project file the app then fails to load the project; in a repo `.lpm.yml` it silently drops every service and profile from that file. |
| `ready` | see below | When the service counts as ready. Services that depend on it start once it is. |
| `restart` | string | `on-crash` starts the service again when it crashes; `never` (the default) leaves it down. |

The computer that runs lpm picks its own command, so a paired computer or a Linux host runs the one for its system. An SSH project's commands run on its server but are still picked by the system lpm runs on: give an SSH project its server's command in `cmd`. Each file picks for itself before files are merged, so a project file's `cmd` still wins over a repo `.lpm.yml`'s `cmdLinux`.

```yaml
services:
  web:
    cmd: pnpm dev
    cmdLinux: pnpm dev --host 0.0.0.0
    cmdWindows: pnpm run dev:win
```

Dependencies are transitive and determine start order. They do not affect stop order. Reject unknown dependencies and cycles.

A service starts once every service in its `dependsOn` is ready. A dependency without `ready` counts as ready as soon as it starts, so without any `ready` checks services start one after another without waiting. `ready` takes one check:

| Form | Ready when |
|---|---|
| `ready: port` | the service's own `port` accepts connections (the service must set `port`) |
| `ready: 4001` | that port accepts connections |
| `ready: http://localhost:4000/health` | the URL answers with a 2xx status (`https://` too; certificates aren't checked) |
| `ready: { log: "ready in" }` | a line of the service's output contains that text (plain, case-sensitive) |
| `ready: { port: true \| <n>, url: …, log: …, timeout: 60 }` | the mapping form: exactly one of `port`, `url` or `log`, plus `timeout` |

`timeout` is in seconds (1 to 3600, default 30). While a check hasn't passed, the service's tab shows Starting and its dependents' tabs show Waiting. When it times out, its tab shows Not ready and its dependents start anyway, so a start never hangs. Checks on an SSH project run on the host. `lpm wait --service <name>` waits for the same check.

With `restart: on-crash`, a service whose command ends with an error code starts again in its tab after 2 seconds, then after 4, 8, 16 and 32 if it keeps crashing. After five tries lpm leaves it crashed; once it has stayed up for a minute, the count starts over. A service that exits with code 0, or is stopped by hand, by Ctrl+C or by a terminate signal, stays stopped. lpm does this while the app is open, on the computer that runs the service. Crash alerts and `serviceCrashed` automations wait until lpm gives up.

A project-file service with the same key as a repo `.lpm.yml` service wins field by field: an empty `cwd`, zero `port`, empty `portConflict`, empty `env`, no `ready`, or no `restart` falls back to the lower file (`restart: never` turns off its `on-crash`), and a non-empty `env` replaces it whole. Repeat `dependsOn` in the overriding entry when the service needs dependencies. `global.yml` and templates hold no services.

### Secrets

An `env` value of a service, action or terminal can point at a secret, so the config carries only the reference:

```yaml
services:
  api:
    cmd: bin/rails s
    env:
      STRIPE_SECRET_KEY: op://Dev/Stripe/secret key
      DATABASE_URL: keychain://saas-app/DATABASE_URL
```

| Form | Read from |
|---|---|
| `op://<vault>/<item>/[section/]<field>` | 1Password, with its command line tool (`op`), which must be installed and signed in on the computer lpm runs on. This is what **Copy Secret Reference** gives in 1Password. |
| `keychain://<name>` | That computer's own store: the Keychain on macOS, Credential Manager on Windows, a private file under `~/.lpm` on Linux. The value is put there from the app: **Config**, **Form**, the key button beside the value. |

- lpm reads the value when the service, action or terminal starts. If it can't, nothing starts and the error names the variable. A service brought back by `restart: on-crash` uses the value read before.
- The value never appears in the config, the terminal's text, the logs or the command line. On an SSH project it reaches the host through a private file that's deleted as it's read.
- The whole value must be the reference; it isn't filled in inside a longer string. A plain value that starts with `op://` is always read as a reference, so a command needs no `op run` around it.
- Each computer reads its own store: a teammate who gets the config adds their own value for a `keychain://` name.
- Label commands (`$(…)`) never read secrets, so those variables are unset in them.
- Never write a secret a user gives you into YAML. Point the value at one of these and ask the user to put the secret there.

## Profiles

Profiles contain defined service names:

```yaml
profiles:
  default: [api, web]
  frontend-only: [web]
```

Starting without an explicit profile uses `default` when present; otherwise it starts every service. A profile in the project file replaces a repo profile of the same name.

## Duplicate projects

A standalone duplicate contains only its identity, root, and parent:

```yaml
name: myapp-feature
root: ~/Projects/myapp-feature
parent_name: myapp
```

A linked Git worktree duplicate also contains the lifecycle marker:

```yaml
name: myapp-feature
root: ~/Projects/myapp-feature
parent_name: myapp
worktree: true
```

Create it with `lpm worktree myapp --label myapp-feature`. Do not add or remove `worktree: true` manually to convert an existing project: lpm must create the Git worktree registration and its branch (`lpm/<copy-name>`, or `worktree_branch` for one started from an issue).

The source must be a local Git repository whose lpm root equals the repository root, with at least one commit. The worktree starts at the source’s current `HEAD` and does not include uncommitted changes. Remove it with `lpm remove <copy-name>` so lpm also removes the worktree registration and generated branch (`--keep-branch` keeps the branch); do not move, trash, or delete its folder directly.

Git leaves ignored files out of a worktree, so the original project's file can name the ones each new worktree brings. Paths are inside the project; `copy` gives each worktree its own copy, `link` a symlink to the project's file (a copy on Windows when the link can't be made). A file the worktree already has is left alone.

```yaml
name: myapp
root: ~/Projects/myapp
worktreeFiles:
  copy: [.env, .env.local]
  link: [config/master.key]
```

Without `worktreeFiles`, worktrees copy the ignored files that look like local configuration (`.env*` other than templates, `*.local`, keys); `worktreeFiles: {}` brings none. The New worktree dialog's Options write this key, and a worktree of a worktree uses the original project's choice.

The parent must exist and load successfully. Every duplicate inherits the parent’s services, actions, zones, profiles, and account choices (`claudeAccount` or `claudeAccounts`, and `codexAccount`) without per-entry overrides, and follows the parent's `autoPull` unless it sets its own. A duplicate's own file may hold only `name`, `root`, `label`, `about`, `parent_name`, `worktree`, `worktree_branch`, `claudeAccount`, `claudeAccounts`, `codexAccount`, `autoPull`, `copySlot`, `copyScripts`, `terminal`, and `work_status`; the validator rejects `extends`, `ssh`, `services`, `actions`, `terminals`, `profiles`, `zones`, `copyPorts`, `copySetup`, and `copyCleanup` there.

`lpm config get` and `lpm config apply` with `--layer project --project <duplicate>` read and write the parent's file, so a change there reaches the parent and every copy.

### Ports in copies

By default every copy runs its services on the original's ports, so only one of them can run at a time. The original's `copyPorts` moves each copy's ports up by its number times a step (100 for `true`): copy 1 runs `web` on 3100 where the original uses 3000, copy 2 on 3200. The Duplicate and New worktree dialogs' **Give each copy its own ports** writes it.

```yaml
name: myapp
root: ~/Projects/myapp
copyPorts: true
services:
  web:
    cmd: npm run dev -- --port $PORT --strictPort
    port: 3000
  api:
    cmd: uvicorn main:app --port $PORT
    port: 8000
    env:
      WEB_URL: http://localhost:3000
```

- lpm numbers each copy when it is made (`copySlot`, kept on this computer) and reuses the lowest free number, so a copy's ports stay the same while it exists.
- With `copyPorts` set, each service starts with `PORT` (its own port), `LPM_PORT_<SERVICE>` for every service with a port (`LPM_PORT_API`), and `LPM_PORT_OFFSET`, in the original too. Write `$PORT` in a command that would otherwise name its port: Next.js and Express read `PORT` by themselves; Vite needs `--port $PORT --strictPort`, Django `runserver $PORT`. A command that writes its port (`-p 3000`) starts every copy on that same port.
- In a copy, an `env` value or `ready` check that names one of the original's local ports (`http://localhost:3000`, `ready: 8000`, a key ending in `PORT`) points at the copy's. `env` values aren't expanded, so use `$LPM_PORT_API` in `cmd`, not in `env`.
- Docker Compose services need their host ports from the variables, for example `"${LPM_PORT_DB}:5432"`.

### Setup and cleanup scripts for copies

The original's `copySetup` runs in each new copy or worktree once its files and dependencies are in place, and `copyCleanup` runs in a copy just before it is deleted. Both run however the copy was made or deleted: the app, the CLI, Talk, an automation, or a phone. The dialogs' **Advanced** section writes these keys.

```yaml
name: myapp
root: ~/Projects/myapp
copySetup: npm run db:create -- "$LPM_PROJECT_NAME" && npm run db:seed
copyCleanup: npm run db:drop -- "$LPM_PROJECT_NAME"
```

- Both run in the copy's folder through the login shell (Git for Windows bash on Windows), with no terminal to answer from. `LPM_PROJECT_NAME` is the copy's project id, `LPM_ORIGINAL_ROOT` the original's folder, and with `copyPorts` set the copy's `LPM_PORT_<SERVICE>` variables are there too.
- Join steps with `&&` so that a failed one stops the rest. A setup script that fails, or runs past 30 minutes, leaves the copy in place and starts nothing in it. A cleanup script that fails, or runs past 5 minutes, doesn't stop the delete; lpm says what it printed.
- Put a script the whole team wants in the repo's `.lpm.yml`. The project file's own key wins over it, and `""` there turns the repo's off. lpm runs a script from `.lpm.yml` only after the user allows it in the app, and asks again when it changes.
- A copy always uses its original's scripts, never ones its own branch brings. Copies of a pull request from a fork run neither. SSH projects have none.
- `copySetup` also readies the folder that `lpm exec --with-changes` runs commands in, on a connected computer and on this one: before the first command there, and again once the script or a lockfile changes. Ignored files aren't there at first, so have the script install the dependencies too (`npm ci && …`). `LPM_PROJECT_NAME` is `<project>-run` then, and `LPM_ORIGINAL_ROOT` is set only where that computer has the project too. `copyCleanup` doesn't run for that folder. When the script fails, the command runs all the same.
- Use an action instead for something to run on demand, and `worktreeFiles` for ignored files a worktree needs.

## Project detection

When creating a config, inspect:

- `package.json` scripts
- `Makefile`
- `docker-compose.yml`
- `Procfile`
- `mise.toml`
- framework-specific server, worker, test, lint, build, migration, and console commands

Classify long-running servers and workers as services. Classify finite commands as actions. Add interactive database consoles, REPLs, and shells as actions with `type: terminal`.
