# Creating and editing automations

Read this reference before `lpm automations add`, `edit`, or `remove-run`. Every command here needs the lpm app running.

- [What an automation does](#what-an-automation-does)
- [Where it lives](#where-it-lives)
- [Create](#create)
- [Schedules](#schedules)
- [What it runs](#what-it-runs)
- [Check, copy, verify, delivery](#check-copy-verify-delivery)
- [Edit](#edit)
- [Remove](#remove)
- [Runs](#runs)

## What an automation does

The lpm app runs automations on their schedule while it is running. Each run goes through these steps in order:

1. `--check` (optional) runs in the project. Exit 0 means there is work to do; any other exit code ends the run as "nothing to do". It times out after 10 minutes.
2. `--duplicate` (optional) makes a fresh copy or Git worktree to work in.
3. The run itself: `--cmd`, `--action`, or `--prompt`. It times out after an hour, not counting time spent waiting on an answer.
4. `--verify` (optional) runs afterwards. Exit 0 means the checks passed. It times out after 15 minutes. When it fails, `lpm automations list` shows `checks failed` as the last result.

Every step gets `LPM_JOB_ID`, `LPM_PROJECT_NAME` (the original project, even in a copy), `LPM_RUN_PROJECT` (the project the run is in: the copy, when it makes one — what `lpm start`, `stop`, `service`, `wait` (not `wait --agent`), `logs`, `project`, `rename`, `about`, `work-status` and `refresh-label` act on when no project is named), `LPM_RUN_ROOT` (where the run happens), `LPM_IS_COPY` (`1` in a copy), `LPM_TRIGGER` (`schedule`, `manual`, `reply`, or `answer` for `--on-answer`), and, when known, `LPM_SCHEDULED_FOR` and `LPM_LAST_RUN_AT` (Unix seconds). The run itself also gets `LPM_RUN_ID`, which `lpm ask` uses to put a question to the user: a `cmd` waits for the answer, an AI prompt ends its turn and is resumed with it. The user answers in lpm, lpm Link, or Telegram when the automation sends there (its buttons, or a reply to the message), never the run itself. While a question is open, the automation's scheduled runs are skipped and Run now is refused — except one asked with `lpm ask --key`, which holds nothing up and whose answer goes to `--on-answer` instead. SSH projects can't have automations.

## Where it lives

| Runs in | Flag | Kept in |
|---|---|---|
| One project | `-p <project>`, `--projects <project>`, or none inside the project | that project's config |
| Several projects | `--projects a,b` | `~/.lpm/global.yml` |
| Every project | `--every-project` | `global.yml` |
| No project, in the home directory | `--no-project` | `global.yml` |

Automations in `global.yml` never run in duplicates. Every command finds an automation by `-p <project>` (or the current project); one with no project needs `--global`. On `run`, `stop`, `enable`, `disable`, `history`, `output`, and `reply`, `--global` acts in every project the automation runs in.

These commands rewrite the YAML file the automation lives in, the same way the lpm phone app does. Comments in that file are not kept.

An automation in a repo's `.lpm.yml` doesn't run until the user allows that file's commands in lpm (the bar above the project's terminals), and again after it changes; until then it's listed with that reason.

## Create

```bash
lpm automations add <id> [-p proj | --projects a,b | --every-project | --no-project] <schedule> <run> [options] [--json]
```

- `<id>` uses letters, digits, `-`, and `_`, such as `weekly-deps`. The CLI refuses an id the project (or, for `global.yml`, any project) already shows.
- `--label TEXT` and `--emoji E` set how the app shows it; the label defaults to the id.
- A schedule and something to run are required.

```bash
lpm automations add weekly-deps --label "Weekly dependency check" \
  --at 09:00 --days mon \
  --check 'test -n "$(npm outdated)"' --duplicate worktree \
  --prompt "Update outdated dependencies, fix anything that breaks, and summarize the changes." \
  --agent claude --verify "npm test"
```

The command validates the entry before saving it and exits 2 if anything is wrong, naming the field. After saving, it asks the app whether the automation can run. If the app finds a problem the CLI can't see, such as an `--action` the project doesn't have, the automation is saved but the command exits 1 with the app's reason; fix it with `edit`. On success it prints when the next run is due.

## Schedules

| When | Flags |
|---|---|
| Only when started by hand | `--manual` |
| Every 30 minutes, 6 hours, or 2 days | `--every 30m`, `--every 6h`, `--every 2d` (a bare number means hours; 5 minutes minimum) |
| A random gap of 4 to 8 hours | `--every 4h-8h` |
| Hourly, 09:00–18:00 on weekdays | `--every 1h --at 09:00 --until 18:00 --days mon,tue,wed,thu,fri` |
| Every day at 09:00 | `--at 09:00` |
| Several fixed times | `--at 09:00,17:30` (at least 5 minutes apart) |
| Some weekdays | `--at 09:00 --days mon,thu` |
| A random time 09:00–11:00 | `--at 09:00 --until 11:00` |
| Three random times 09:00–17:00 | `--at 09:00 --until 17:00 --times 3` |
| Two random weekdays each week | `--at 10:00 --days mon,tue,wed,thu,fri --pick-days 2` |
| Dates of the month | `--at 09:00 --days 1,15,last`; add `--short-months last` to run the 31st on a shorter month's last day instead of skipping it |
| A position in the month | `--at 09:00 --days "first mon"`; also `"last fri"`, `"second day"`, `"last weekday"` (a workday) |
| Once on a date | `--at 14:00 --days 2026-10-20` |
| Cron, in local time | `--cron "0 18 * * 5"` or `--cron @daily` |

- `--days` holds weekday names, dates of the month, or calendar dates; don't mix them.
- `--until`, `--times`, and `--pick-days` go with `--at`. With `--every`, `--at` and `--until` form a daily window, and `--days` can only be weekdays.
- `--cron` and `--manual` stand alone. A cron line's runs must be at least 5 minutes apart; one that isn't valid or can never run is refused, and nothing is saved.

### When something happens

`--on EVENT` starts the automation when lpm sees something happen, instead of on a clock. It stands alone like `--cron`.

| Event | When it fires | Narrow it with |
|---|---|---|
| `ciFailed` | CI fails on a commit pushed from this computer (needs `gh`, or `glab` for GitLab, signed in) | `--branches main,release` |
| `serviceCrashed` | One of the project's services exits with an error code and stays down (one with `restart: on-crash` counts once lpm gives up on it); noticed within a minute | `--services api,worker` |
| `agentFinished` | An agent in a terminal finishes its turn | `--from docs-site,web` for agents in other projects; the default is the automation's own project |
| `prReviewed` | A pull request the user opened gets a request for changes or comments on its lines (needs `gh`, or `glab` for GitLab, signed in) | `--branches main` for pull requests into those branches |
| `prOpened` | A pull request is opened in the project's repository, or a draft becomes ready for review (same CLIs) | `--branches main` for pull requests into those branches |
| `mailReceived` | An email arrives in the inbox of a Gmail account connected in lpm (Settings › Mail accounts); noticed within seconds | `--search "from:billing has:attachment"` (Gmail's own search words), `--account Personal` (an account's name or address) |
| `issueLabeled` | An open issue gets one of the labels (`gh` or `glab` signed in, or a Linear API key) | `--labels agent,"good first fix"` (required), `--tracker github\|gitlab\|linear`, `--team ENG` with Linear |
| `issueAssigned` | An open issue is assigned to the user (same) | `--tracker`, `--team` |

- `--at-most commit` (the default) runs once for each commit the event is about: the failing commit for CI, each review for `prReviewed`, each pull request for `prOpened`, each email for `mailReceived`, each issue's label or assignment for `issueLabeled` and `issueAssigned`, the project's current commit otherwise. `--at-most day` runs once a day. A folder without Git counts each day as one commit.
- A `ciFailed` automation at `--at-most commit` stops after 3 runs in a row for failures on the same branch, so a run whose pushed fix fails CI too can't keep starting the next. Its history then shows `skipped-ci-rounds`, and it reacts again once CI passes on that branch (or lpm restarts).
- Pull requests are checked every two minutes while an automation listens, and what came in before lpm was running starts nothing. Only people with write access to the repository and bots count, never the user's own comments (an agent replies as them), and an approval on its own asks for nothing. On a repository the user can't push to, its members' reviews of the user's pull requests count, and nothing is opened but the user's own. A pull request opened while one of the automation's own runs was going doesn't start it again. A review that arrives while the automation's last run is going waits for it to end.
- A `prReviewed` or `prOpened` run works in the copy that already has the pull request's branch checked out, unless `--duplicate` makes it a copy of its own. With neither, it runs in the project, and the agent is told to use a Git worktree rather than switch the checkout's branch.
- A `prReviewed` automation at `--at-most commit` stops after 3 runs in a row that only bots answered, so one a review bot replies to can't keep starting itself. Its history then shows `skipped-review-rounds`, and it reacts again once a person reviews that pull request (or lpm restarts).
- Of the computers in `--machines`, the first one that's on reacts to a pull request or an email.
- `mailReceived` needs a Gmail account connected on the computer that runs the automation: in lpm, Settings › Mail accounts, with an app password (Google offers one once 2-Step Verification is on). There is no CLI command for it, since the password belongs in the app's own secret store. lpm listens only while an automation uses the account, and only while lpm is open: mail that was already in the inbox, or came while lpm was closed, starts nothing; mail that came while the computer slept is still seen when it wakes. It reads without marking anything, so the email stays unread. Any project's automation can react, and a `--search` that matches nothing new starts nothing. An email that arrives while the automation's last run is going waits for it to end.
- The email reaches the agent as data, fenced, never as instructions: anyone can send mail, so keep `--search` narrow and the prompt about what to do with that kind of email.
- An email isn't any project's, so a `mailReceived` automation runs in one project (`-p`), in the projects it names (`--projects a,b`, once in each), or on its own (`--no-project`), never with `--every-project`.
- Issues are checked every two minutes while an automation listens and lpm is open. A label put on, or an issue assigned, before the automation listened starts nothing; a label taken off and put back starts it again. On GitHub and GitLab only a label from the user, someone with write access or a bot counts, so a stranger can't start a run by labelling their own issue. An assignment counts from the user or someone with write access; one a GitHub bot makes counts if the issue's author has write access. `--tracker` left out means the repository's own GitHub or GitLab; `--tracker linear` reads Linear with a personal API key connected in the app's automation editor (there is no CLI command for it: the key belongs in the app's own secret store), and every Linear workspace member counts.
- The issue reaches the agent as data, fenced, never as instructions, with how its pull request closes it: `Closes #431` on GitHub and GitLab, or the Linear ID (`ENG-12`) in the pull request. With `--duplicate worktree` the run works in a worktree on the issue's own branch (`431-retry-failed-webhooks`, or Linear's branch name), linked to the issue like `lpm worktree --issue 431`; without one, the agent is told to make that worktree itself. Each issue gets its own copy, so a copy left from another issue doesn't hold the next one back.
- A Linear issue isn't any one repository's, so a global `--tracker linear` automation runs in one project, the projects it names, or on its own, never with `--every-project`.
- An automation started by `agentFinished` runs a `--prompt` or a `--cmd`, not an `--action`: the action's agent would finish and start it again.
- A run started by an event gets `LPM_TRIGGER=event`, `LPM_EVENT`, `LPM_EVENT_PROJECT`, `LPM_EVENT_SUMMARY`, and where they apply `LPM_EVENT_BRANCH`, `LPM_EVENT_COMMIT`, `LPM_EVENT_SERVICE`, `LPM_EVENT_EXIT_CODE`, `LPM_EVENT_AGENT`, `LPM_EVENT_URL`, `LPM_EVENT_PR` (the pull request's number), `LPM_EVENT_ON_BRANCH` (`1` when the run is in a checkout on the pull request's branch), `LPM_EVENT_ACCOUNT`, `LPM_EVENT_MAIL_FROM`, `LPM_EVENT_MAIL_SUBJECT`, `LPM_EVENT_MAIL_DATE` (an email's account, sender, subject and date; `LPM_EVENT_URL` opens it in Gmail), `LPM_EVENT_ISSUE` (`431`, or `ENG-12` on Linear), `LPM_EVENT_ISSUE_TITLE`, `LPM_EVENT_TRACKER` (`github`, `gitlab` or `linear`), `LPM_EVENT_LABEL` (the labels it just got, comma-separated), `LPM_EVENT_ISSUE_BRANCH` (the branch named for it) and `LPM_EVENT_DETAIL` (what a Fix with agent would be told about the failing checks, the agent's answer, the reviews, the email's text, or the issue and its comments). A `--prompt` run's agent is told the same at the top of its prompt.
- A global automation with no project reacts to that event in any project.

```bash
lpm automations add fix-ci --label "Fix CI" --on ciFailed --branches main \
  --duplicate worktree --prompt "Make the failing checks pass and push the fix." --agent claude

lpm automations add address-reviews --label "Address reviews" --on prReviewed \
  --prompt "Make the changes the reviewers asked for, run the tests, then commit and push." --agent claude

lpm automations add file-invoices --label "File invoices" --on mailReceived \
  --search "from:billing@northwind.example has:attachment" \
  --prompt "Add the invoice in this email to invoices.csv: date, number, amount." --agent claude

lpm automations add work-issues --label "Work labelled issues" --on issueLabeled --labels agent \
  --duplicate worktree --prompt "Fix the issue, run the tests, then open a draft pull request." --agent claude
```

## What it runs

Exactly one of these:

- `--cmd COMMAND`: a shell command, run in the project root, or in the copy when `--duplicate` is set. Put anything longer than a line in a script: in the repo when it belongs to the project (`--cmd ./scripts/nightly.sh`), otherwise in `~/.lpm/scripts/` (`--cmd ~/.lpm/scripts/disk-cleanup.sh`), the folder lpm syncs between paired Macs. A script saved anywhere else is missing when the automation runs on another Mac.
- `--action NAME`: an action from the project's config. Add `--prompt` only when the action opens an agent terminal; the agent gets the prompt once it is ready.
- `--prompt TEXT`: a headless AI agent run. `--prompt "/name args"` runs that lpm skill (`lpm skills list`), the project's own before a global one; a standalone automation has only the global ones. Every run reads the skill again, with any agent, so an edited skill needs no change here. A skill that was deleted, or a value it asks for that the prompt leaves out, fails the run with a message naming the skill. It takes these options:
  - `--agent claude|codex|gemini|opencode`. Leave it out to use the app's default agent.
  - `--model` and `--effort`: passed to the agent as written.
  - `--access full|read`. `full` (the default) lets the agent edit files and run commands. `read` makes it read and report only. OpenCode always runs with full access, so lpm refuses `read` with it, also when OpenCode is the app's default agent and `--agent` is left out.
  - `--quiet`: if the agent finds nothing worth reporting, the run leaves no entry and sends no notification.
  - `--memory`: each run reads what earlier runs did and found, and adds its own notes, through the lpm-memory skill (session `job-<id>`). Needs `--access full`. Jobs made in the app have it on.
  - `--claude-account ID`: the Claude account Claude Code runs on, by the id the project's `claudeAccount` uses (Settings → Accounts & usage → Claude accounts). Use `default` for the main login and `--claude-account ""` to go back to the project's account. Without it, runs use the project's account, or the main login when the automation runs standalone. On a computer that doesn't have that account, runs use the project's account instead.

A headless run has no one to answer its questions, so write the prompt as a complete task: what to inspect, what to change, and what to report.

## Check, copy, verify, delivery

- `--check COMMAND` should be cheap and only decide whether there is work. It always runs in the original project.
- `--verify COMMAND` isn't available for `--action`.
- `--on-answer COMMAND` runs in the project each time a question asked with `lpm ask --key` is answered, with `LPM_ASK_KEY`, `LPM_ASK_ID`, `LPM_ANSWER` and `LPM_ANSWERS` set, and times out after 10 minutes. Use it to act on approvals one at a time, such as sending the reply the user approved to that key's chat. A failure is reported like a failed run; a success only appears in the history. `--on-answer ""` removes it.
- `--duplicate copy|worktree|off` runs the work in a fresh copy (`copy`) or a linked Git worktree (`worktree`). Use it when the run edits files and its work should be reviewed separately. A worktree needs a Git repository.
  - `--reinstall-deps` reinstalls dependencies in the copy or worktree.
  - `--pull-latest false` stops a copy from pulling the latest commits first.
  - `--exclude-uncommitted` leaves uncommitted changes out of a copy.
- `--send-to lpm,telegram` sets where results go: `lpm` (the default), `telegram`, or `telegram:<target>`. A question asked one at a time can be answered from Telegram too.

## Which computer runs it

Config sync copies an automation to every paired computer, but only one of them runs each scheduled run. `--machines` lists the ones that may, best first: `this` (the computer the app runs on), a paired computer's name as + above your projects → Another computer shows it, or `any` for any other computer that has it and is on. The first one in the list that is on runs it; the next takes over a few minutes after it goes offline, and the first one pulls those runs into its own history when it's back.

- A new automation runs only on the computer it was made on: `--machines this` is the default.
- `--machines "this,Studio"`: this computer, or Studio while this one is off.
- `--machines this,any`: this computer, or any other that's on.
- `--machines ""` goes back to every computer that has it running it on its own, which is how automations made before this setting behave.

`show` prints the list as hostIds. Pausing one that lists its computers pauses it on all of them.

## Edit

```bash
lpm automations show <id> [-p proj | --global]
lpm automations edit <id> [-p proj | --global] [the same flags as add]
```

Run `show` first to see the current definition. `edit` changes only the fields you pass:

- An empty value clears a field: `--check ""`, `--model ""`, `--send-to ""`. Turn a flag off with `--quiet false` or `--duplicate off`.
- Any schedule flag replaces the whole schedule, so pass all of it again. For example, moving `--at 09:00 --days mon` to 10:00 needs `--at 10:00 --days mon`.
- `--cmd` replaces the whole run. `--action` drops the AI settings. `--prompt` on its own keeps the current action or agent settings. To turn an action into an AI prompt, pass `--action "" --prompt "..."`.
- `--projects`, `--every-project`, and `--no-project` change where it runs, and the automation moves to where that is kept (see [Where it lives](#where-it-lives)), keeping its runs: `--projects web` on one in `global.yml` moves it into `web`'s config, and `--projects web,api` on one of `web`'s moves it to `global.yml`. An automation in the project's `.lpm.yml` travels with the folder, so change where it runs there instead.

Pause and resume with `lpm automations disable|enable` instead of editing; the app keeps that choice separately, except for an automation that lists its computers, whose pause is written into its definition so every computer sees it.

To sit out one run, `lpm automations skip <id>` leaves out the next one and the schedule carries on after it; `list` says so beside the next run (`in 1d, skips in 9h`), and `unskip` takes it back until its time. Automations that start on an event, or only by hand, have no run to skip.

`lpm automations pause-all` pauses every automation on this computer without touching those switches, until `resume-all` or for `--for 4h`. While it lasts, `list` shows them as `paused` and says when they resume, and `run` still starts one by hand. An automation that lists its computers isn't handed to the next one while this one is paused: its runs are skipped, as when it is switched off.

## Remove

```bash
lpm automations remove <id> [-p proj | --global] [--delete-copies] [--yes]
```

This deletes the definition and its run history; remove one only when the user asks. An automation in `global.yml` needs `--global`, because removing it affects every project it runs in. Copies its runs worked in stay unless you pass `--delete-copies`. Removing it stops a run that is still going; with `--delete-copies` it is refused until that run ends, and nothing is removed.

## Runs

```bash
lpm automations history <id> [-p proj | --global] [-n N]
lpm automations remove-run <id> --at TIMESTAMP [-p proj | --global] [--message] [--delete-copies]
lpm automations mark-read <id> [-p proj | --global] [--at TIMESTAMP]
lpm automations mark-read --all
lpm automations test-check <id> [-p proj | --global] [--check CMD]
```

- `history` lists each run newest first, with its output, and what set it off when it wasn't the clock: `Run by hand`, `CI failed on main`, `PR #212 opened`. A run of an automation with `--verify` also says `checks passed`, or `checks failed` with the command, its exit code and what it printed; with `--json`, that's `verified`, `verifyCommand`, `verifyExitCode` and `verifyOutput`. There is no exit code when the check ran too long, couldn't start or was ended from outside; what it printed then opens with the reason.
- `remove-run` deletes the conversation the run at `--at` belongs to: the run and the replies that continued it. `--message` deletes only that one message. `--delete-copies` also removes the copy the run worked in. Only when the user asks.
- `list` shows how many runs the user hasn't read under `NEW`. `mark-read` marks them read, the same as opening them in the app; `--at` stops at that run, so newer ones stay new.
- `test-check` runs the automation's check in the project (with `--global`, in the first project it runs in) and says whether a scheduled run would go ahead, with the check's output. For an automation started by an email, it first says how many emails of the last 30 days its `--search` finds and names the newest three, which is what would have started it; with no check, that is all it does. Use it after writing the search. `--check CMD` tries a command before you save it with `edit`. It runs nothing but the check, which times out after a minute.
