# lpm: run AI coding agents in parallel, next to your dev servers

<p align="center">
  <i>Start every service in one click, give each agent its own copy of the project,
  and answer the one that needs you, at your desk or on your phone.</i>
</p>

<p align="center">
  <a href="https://lpm.cx"><img src="https://img.shields.io/badge/website-lpm.cx-blue" alt="Website"></a>
  <a href="https://github.com/gug007/lpm/releases/latest"><img src="https://img.shields.io/github/v/release/gug007/lpm" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/gug007/lpm" alt="MIT license"></a>
  <a href="https://www.opensourcealternatives.to"><img src="https://www.opensourcealternatives.to/badge-osa.svg" alt="As seen on Open Source Alternatives" height="20"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#command-line">Command line</a> ·
  <a href="https://lpm.cx/docs">Docs</a> ·
  <a href="https://lpm.cx/demo">Live demo</a>
</p>

<p align="center">
  <img src="website/public/screenrecording/start-project-claude.gif" alt="Starting a project in lpm and running Claude Code next to its services" width="800">
</p>

lpm is a free, open-source desktop app for macOS, Windows, and Linux. It runs your dev servers and AI coding agents in one window, so you stop juggling terminals.

It's for developers who:

- **run several agents at once** and want each one in its own copy of the project
- **work on apps with several services**, such as a web app, an API, a worker, and a database
- **switch between projects** without stopping what's running
- **keep agents on another machine**, such as a Mac mini or a Linux server, and drive them from a laptop or phone

If lpm saves you time, **star this repo**: it's how other developers find it.

## Features

**Projects**

- Finds the dev servers in a folder you add or a repo you clone: Node, Python, Ruby, Go, Rust, PHP, Java, .NET, Docker Compose, and [more](https://lpm.cx/stacks)
- Starts and stops every service with one click, or only the ones in a [profile](https://lpm.cx/docs/profiles)
- Shows live output and listening ports for each service, and checks for port conflicts
- Turns tests, migrations, and deploys into one-click [actions](https://lpm.cx/docs/actions)
- Runs services natively, with no Docker required. If it runs in a terminal, lpm can run it

**AI agents**

- Shows which agent is working, done, or needs you, with sounds and notifications
- Shows Claude Code and Codex as a [chat](https://lpm.cx/docs/chat-view), with buttons to answer a question or a permission request
- Gives each agent its own folder with [project copies and Git worktrees](https://lpm.cx/docs/copies-and-worktrees)
- Tracks your [Claude Code and Codex usage limits](https://lpm.cx/claude-code-codex-token-usage), and can give each project its own [Claude account](https://lpm.cx/claude-code-multiple-accounts)
- [Reviews changes](https://lpm.cx/docs/review-and-git) as one diff, writes commit messages, and opens GitHub pull requests and GitLab merge requests
- Runs prompts and commands as [automations](https://lpm.cx/docs/automations), on a schedule or when something happens, such as a CI failure

**Other devices**

- Controls projects on [another computer or a Linux server](https://lpm.cx/docs/other-computers) from your sidebar
- Pairs with [lpm Link](https://lpm.cx/docs/phone) on your phone, to start services and answer agents

### Supported agents

| Agent | What lpm adds |
| --- | --- |
| Claude Code, Codex | One-click buttons, live status, resume, fork, and a model picker |
| Gemini CLI, OpenCode, Cursor CLI | Live status and resume |
| omp | Live status |
| Any other command-line agent | Runs in the built-in terminal |

lpm doesn't install the agents. You use your own CLI and account.

### How lpm compares

- Side by side with [cmux](https://lpm.cx/vs/cmux), [Conductor](https://lpm.cx/vs/conductor), [Warp](https://lpm.cx/vs/warp), [Ghostty](https://lpm.cx/vs/ghostty), [iTerm2](https://lpm.cx/vs/iterm2) and [tmux](https://lpm.cx/vs/tmux)
- Guides: [best terminal for Claude Code and Codex](https://lpm.cx/best-terminal-for-claude-code-and-codex), [best terminal for Mac](https://lpm.cx/best-terminal-for-mac), [best terminal for Claude Code on Windows](https://lpm.cx/terminal-for-windows-developers), [apps to run several agents](https://lpm.cx/best-apps-to-run-multiple-coding-agents)

## See it in action

| | |
| --- | --- |
| **Add a project**: pick a folder or clone a repo<br><br><img src="website/public/screenrecording/add-project.gif" alt="Adding a new project in the lpm desktop app" width="400"> | **Start a project**: one click, live output for every service<br><br><img src="website/public/screenrecording/start-project.gif" alt="Starting a project in the lpm desktop app" width="400"> |
| **Duplicate a project**: run an agent in each copy, in parallel<br><br><img src="website/public/screenrecording/duplicate-project.gif" alt="Duplicating a project in lpm" width="400"> | **Switch fast**: start, stop, and jump between projects<br><br><img src="website/public/screenrecording/fast-start-stop-projects.gif" alt="Switching between projects in lpm" width="400"> |
| **Split terminals**: put services and agents side by side<br><br><img src="website/public/screenrecording/split-window.gif" alt="Splitting terminals in lpm" width="400"> | **Use your phone**: start services and talk to agents<br><br><img src="website/public/screenrecording/lpm-link.gif" alt="Pairing lpm Link on an iPhone and controlling a project on the Mac" width="400"> |

## Install

| System | Requirements | Download |
| --- | --- | --- |
| macOS | 12 or later | [Apple Silicon](https://github.com/gug007/lpm/releases/latest/download/lpm-desktop-macos-arm64.dmg) · [Intel](https://github.com/gug007/lpm/releases/latest/download/lpm-desktop-macos-amd64.dmg) |
| Windows (beta) | Windows 11 x64, [Git for Windows](https://git-scm.com/downloads/win) | [Installer](https://github.com/gug007/lpm/releases/latest/download/lpm-desktop-windows-amd64-setup.exe) |
| Linux (beta) | x86-64, glibc 2.35 or later (Ubuntu 22.04 or newer) | [.deb](https://github.com/gug007/lpm/releases/latest/download/lpm-desktop-linux-amd64.deb) · [.rpm](https://github.com/gug007/lpm/releases/latest/download/lpm-desktop-linux-amd64.rpm) · [AppImage](https://github.com/gug007/lpm/releases/latest/download/lpm-x86_64.AppImage) |

- **macOS**: open the `.dmg` and drag lpm to Applications.
- **Windows**: run the installer. The beta isn't code-signed yet, so if SmartScreen appears, choose **More info**, then **Run anyway**. See the [code signing policy](https://lpm.cx/code-signing).
- **Linux**: install the package you downloaded:

  ```bash
  sudo apt install ~/Downloads/lpm-desktop-linux-amd64.deb   # Debian, Ubuntu
  sudo dnf install ~/Downloads/lpm-desktop-linux-amd64.rpm   # Fedora
  ```

The [install guide](https://lpm.cx/docs/install) covers the AppImage, updates, checksums, troubleshooting, and removing lpm.

**On your phone**, get lpm Link from the [App Store](https://apps.apple.com/us/app/lpm-link/id6788396977) (iPhone and iPad) or [Google Play](https://play.google.com/store/apps/details?id=cx.lpm.mobile) (Android).

## Quick start

1. Click **+** in the sidebar and pick a project folder, or paste a Git URL to clone one. lpm finds its dev servers.
2. Press **Start**. Each service gets a tab with its live output.
3. Click **Claude** or **Codex** in the project's header and send it a prompt.
4. To give a second agent its own folder, right-click the project and choose **Duplicate** or **New worktree**.

The sidebar shows each agent as Working, Needs you, or Done.

## Configuration

lpm writes the config for you when you add a project. You can change it in the app, as a form or as YAML.

To share a setup with your team, commit a `.lpm.yml` at the root of the repo:

```yaml
services:
  db: docker compose up postgres
  api:
    cmd: npm run dev
    cwd: ./api
    port: 4000
    dependsOn: [db]
    ready: port        # services that depend on api wait for its port
  web:
    cmd: npm run dev
    cwd: ./web
    port: 3000
    dependsOn: [api]

actions:
  test: npm test
  migrate:
    cmd: npm run db:migrate
    label: Migrate DB
    confirm: true      # ask before running

profiles:
  default: [db, api, web]
  backend: [db, api]
```

lpm merges these files. When two set the same thing, the higher one in this table wins:

| File | Applies to |
| --- | --- |
| `~/.lpm/projects/<name>.yml` | One project, only for you |
| `<repo>/.lpm.yml` | One project, for everyone who clones it |
| `~/.lpm/global.yml` | Actions and terminals in all your projects |

See the docs for [services](https://lpm.cx/docs/services), [actions](https://lpm.cx/docs/actions), [config layers](https://lpm.cx/docs/layers), [templates](https://lpm.cx/docs/templates), and [complete examples](https://lpm.cx/docs/recipes).

## Command line

The `lpm` command controls the app from any shell. Install it in **Settings → Agents → lpm skills and CLI**.

```bash
lpm list                             # projects, what's running, and agents
lpm start my-app --profile backend   # start a profile's services
lpm wait my-app --service api        # wait until a service is ready
lpm logs api -p my-app -n 50         # last 50 lines of a service's output
lpm service api restart -p my-app    # restart one service
lpm status                           # what each agent is doing
lpm duplicate my-app -n 2            # make two copies
lpm stop my-app
```

Commands that change something need the app running. In a project's folder you can leave out its name, and most commands take `--json`. See the [CLI reference](https://lpm.cx/docs/cli).

## AI agent skills

Skills teach your agent to set up and control lpm for you. The app installs them together with the `lpm` command, or you can add them yourself:

```bash
npx skills add gug007/lpm
```

Then tell your agent "set up lpm for this project".

| Skill | What it does |
| --- | --- |
| [`lpm-config`](lpm-config/SKILL.md) | Writes and edits project config |
| [`lpm-cli`](lpm-cli/SKILL.md) | Starts and stops projects, reads logs, and makes copies |
| [`lpm-memory`](lpm-memory/SKILL.md) | Saves work notes, so another agent can pick up where the last one left off |
| [`lpm`](lpm/SKILL.md) | Shortcut that loads `lpm-config` and `lpm-cli` |

`lpm-config` and `lpm-cli` need the `lpm` command.

## Privacy and security

- lpm needs no account and never sends us your code.
- The app sends crash reports and a daily usage ping with no ID. You can turn off both in **Settings → General**.
- AI features, such as commit messages, run through your own agent CLI and account.

Read the [privacy policy](https://lpm.cx/privacy) and [what lpm sends over the network](https://lpm.cx/security). To report a vulnerability, follow [SECURITY.md](SECURITY.md).

## Build from source

You need Node.js 22, Rust, Go, and Tauri's [prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/gug007/lpm.git
cd lpm/desktop/frontend
npm ci
LPM_DIR="$HOME/.lpm-dev" npm run tauri dev
```

`LPM_DIR` keeps the dev build's data apart from an installed lpm, which uses `~/.lpm`.

| Folder | Contents |
| --- | --- |
| [`desktop/frontend`](desktop/frontend) | Desktop app: React and TypeScript UI, with a Rust and Tauri 2 backend in `src-tauri` |
| [`cli`](cli) | The `lpm` command, in Rust |
| [`mobile`](mobile/README.md) | lpm Link for iOS and Android |
| [`website`](website/README.md) | [lpm.cx](https://lpm.cx), in Next.js |
| [`relay`](relay/README.md) | Cloudflare Worker for joining a shared terminal tab from a browser |
| [`ping`](ping/README.md) | Cloudflare Worker that counts the daily usage pings |
| [`tailnet`](tailnet) | Built-in Tailscale support, in Go |

## Feedback and contributing

- **Bugs**: [open an issue](https://github.com/gug007/lpm/issues/new)
- **Ideas and questions**: [start a discussion](https://github.com/gug007/lpm/discussions)
- **Code**: read [CONTRIBUTING.md](CONTRIBUTING.md) for tests, conventions, and pull requests

You can also send feedback from the app with **lpm menu → Help Improve lpm…**.

## License

[MIT](LICENSE)
