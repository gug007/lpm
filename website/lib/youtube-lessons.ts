export const YOUTUBE_PLAYLIST_URL =
  "https://www.youtube.com/playlist?list=PLGgzBw1aFVk8";

const LESSONS = {
  "add-project": {
    id: "AWd3UbKqCSI",
    name: "Add Your First Project in lpm: Pick a Local Folder or Clone a Git Repository",
    description:
      "Add your first project to lpm on your Mac: open a folder that's already on disk, or clone a Git repository by pasting its URL. lpm finds the dev server in package.json, and every new project opens ready to start Claude Code or Codex in it.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "start-project": {
    id: "-QsKc192DJ4",
    name: "Start and Stop Your Dev Server in lpm: No Config, Just Click Start",
    description:
      "Start your local dev server in lpm with one click, and stop it with the same button. lpm reads the dev script in package.json, or the processes in a Procfile, when you add the folder, so there's no config to write. A project with several services (an API, a web app and a background worker) starts with the same click, shows side by side in the All view, or starts just one service from the menu next to Start. Then click the port on a service's tab, and your app opens right inside lpm.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "edit-services": {
    id: "IBuykjB50pQ",
    name: "Edit and Add Services in lpm",
    description:
      "When you add a project, lpm turns its dev command into a service, a command it keeps running while you work. This video fixes that service in a form (open the menu next to Start, click the pencil, set the port it serves on, and choose what happens when the port is busy), then adds the API lpm missed, starts both with one click, and opens the running shop right inside lpm.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "add-action": {
    id: "N2aFWV_dYqI",
    name: "Add an Action in lpm: Turn Any Command Into a One-Click Button",
    description:
      "Turn any command you keep typing into a one-click button in lpm. Click + Action in a project's header, give the action a name and the command exactly as you'd type it in a terminal, choose how it runs, and click Create action. Click your new button and its output pops up in a card right under it, or it runs quietly in the background with a notice in the corner. lpm also suggests your package.json scripts, so a Build button takes one click, and a right-click moves, edits or deletes any action.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "switch-profiles": {
    id: "vxMuocYi-OE",
    name: "Switch Between Profiles in lpm: Run Only the Services You Need",
    description:
      "Run only the services you need in lpm: save the ones you use every day as a profile, and switch a running project between profiles with one click, no config file. storefront runs an API, a web app, a background worker and Storybook; a profile called everyday runs just the API and the web app, and full brings all four back.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "parallel-agents": {
    id: "CIg-rOI1rR4",
    name: "Run Agents in Parallel in lpm: Duplicate Your Project into Two, Three, or More Copies",
    description:
      "Run Claude Code and Codex in parallel on the same codebase with lpm: duplicate a project into two, three or more copies, give each copy its own AI coding agent and its own task, and watch them work side by side.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "multiple-accounts": {
    id: "TosPjfynD5o",
    name: "Use Multiple Claude Code Accounts on One Mac",
    description:
      "Claude Code keeps one login per Mac, so a second subscription usually means /logout, /login, and every terminal moving with you. lpm keeps a separate login for each Claude account, lets every project pick the account its sessions run on, and shows each account's 5-hour and weekly limits, so you can move a project to another account when one runs low.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "accounts-switching": {
    id: "5r3Rx55xgtk",
    name: "Switch Claude Code Accounts Automatically Before You Hit a Limit",
    description:
      "With two Claude Code subscriptions on one Mac, lpm can move new Claude sessions to your next account by itself when one gets close to its 5-hour or weekly limit. Turn on Switch accounts automatically in Settings → Accounts & usage, confirm each account is yours alone, put your accounts in turn order, and choose whether lpm asks first or switches on its own. Sessions already running stay on their account; only new ones move, and they go back to the first account once its limit resets.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "codex-statusline": {
    id: "DjqD9-ZWjXs",
    name: "Codex Statusline: Show Usage Limits and Context Left in lpm",
    description:
      "See how much context is left and how much of your Codex 5-hour and weekly usage limits remains, right in the Codex CLI status line under the prompt. This lesson sets the status line up in lpm's visual editor, with no config.toml editing: pick the Usage layout, remove what you don't need, then open a fresh Codex session to see your own numbers and watch them change after one answer.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "claude-statusline": {
    id: "n_YupNvB0iM",
    name: "Claude Code Statusline: Show Usage Limits and Context Left in lpm",
    description:
      "Turn on a Claude Code statusline in lpm that shows how much context your chat has left and how much of your 5-hour and weekly usage limits you've used, right above the box you type in. Pick a layout, learn to read it, trim it, and the Claude Code session you already have open picks it up without a restart.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "review-code-changes": {
    id: "052osNYl05U",
    name: "Review Code Changes in the lpm Terminal",
    description:
      "Claude Code edits the files in your project folder and commits nothing. lpm shows every change it made as a diff right next to the terminal, so you can read each line, undo a file you don't want, and commit the rest from the same window.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "action-zones": {
    id: "mbOih5HiU7w",
    name: "Action Zones in lpm: Stack Your Buttons in Rows and Layers",
    description:
      "Too many action buttons in your lpm header? A zone gives a group of them a framed spot of its own, up to three rows tall, with layers you flip between and a fold that turns the whole zone into one button. Everything here is done from right-click menus: start a zone from a button, name it and set its height, move buttons in, add named layers, then fold it away.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "connect-iphone": {
    id: "6tiTDB6XynM",
    name: "Run Claude Code from Your iPhone: Connect lpm Link to Your Mac with Built-in Tailscale",
    description:
      "Run Claude Code on your Mac from your iPhone, at home or on cellular. Step by step: turn on Remote control in lpm, set up Built-in Tailscale on the Mac and in the free lpm Link app, pair the two, send Claude Code a prompt from your phone, take the session back on your Mac, and reconnect away from home.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "create-an-automation": {
    id: "2Ov4_0Hu1jQ",
    name: "Create an Automation",
    description:
      "Create an automation in lpm, step by step: an AI agent that checks a project's code on a schedule, on its own, and keeps what it found for you to read. Name it, write the prompt, pick Claude Code, the model and the effort, choose the project it runs in and whether it may change files, set it to every weekday evening, then run it once right away and read the result.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "run-any-ai-coding-agent": {
    id: "0sH6QHobYbo",
    name: "Run Any AI Coding Agent in lpm: Claude Code, Codex, Cursor and More",
    description:
      "Claude Code and Codex come built into lpm, and any other AI coding agent you run in a terminal can join them as a button in the project header. Here Cursor's command line agent is added with + Action, a name and the command you'd type, then runs side by side with Claude Code in the same project, both answering the same question while the sidebar tracks each one. Gemini CLI, OpenCode or any other terminal agent works the same way.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "auto-pull-complete-guide": {
    id: "qH5J5hdOqYw",
    name: "Auto Git Pull in lpm: The Complete Guide",
    description:
      "lpm can pull your teammates' commits into your local projects by itself. A blue arrow in the sidebar shows that origin has new commits; rest the pointer on it and turn on auto pull for all projects or just one. From then on each background check pulls new commits in by itself, with a note you can undo, and the project's Git menu keeps an Undo auto pull too. Auto pull only ever fast-forwards: it waits while you have uncommitted changes, while you have commits of your own to push, and while an agent is working in the project. Turn it off for one project from its Git menu, or choose Off, Chosen or All in Settings › Git.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "dynamic-action-labels": {
    id: "PFqMprk44cs",
    name: "Dynamic Action Labels in lpm: Buttons That Show Live Info",
    description:
      "Make lpm's action buttons show live information. In an action's name, double braces hold variables lpm fills in from Git, like {{git.tag}} and {{git.tagAge}} for your last release and how long ago it was, or {{git.nextPatch}} for the version a release will make, and a $(command) shows the first line any command prints, like a count of the to-do comments in your code. Everything is done in the action form: edit a Release button so it reads Release v1.4.2 (3d ago), watch it update by itself after a release, and add a To-dos button whose label counts them. Git variables follow Git on their own; commands run again every minute and after any background action in the project.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "share-terminal-in-browser": {
    id: "pxhm-rVTcF8",
    name: "Share Your Claude Code Terminal with Anyone, Right in Their Browser",
    description:
      "Share a Claude Code terminal tab from lpm with anyone: they follow it live in their browser with nothing to install, and type in it with you once you let them. Click Share, send the link, check the four emoji, let them in, and stop sharing whenever you like.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "claude-code-codex-remote-server": {
    id: "C2VwywMpLK8",
    name: "Run Claude Code and Codex on a Remote Server from Your Mac",
    description:
      "Run Claude Code and Codex on a remote Linux server and work with them from lpm on your Mac: click + above your projects, choose Server, type what you'd type after ssh, and lpm installs itself there and pairs over SSH. The server's projects show in your sidebar and open like local ones, while the agents run on the server.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "keep-agents-running-on-server": {
    id: "uiOIrquoGwg",
    name: "Run Claude Code & Codex on a Server — Keep Agents Running When You Close Your Laptop",
    description:
      "Close your laptop and Claude Code stops. Run it on an always-on machine with lpm instead, a Mac mini or a Linux server, and it keeps working: connect the server, start Claude Code and Codex there, close the lid, and come back to finished work.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "automations-that-ask-you-first": {
    id: "NREK5dZTpj4",
    name: "Automations That Ask You First: Answer and the Agent Keeps Going",
    description:
      "Let an lpm automation stop and ask you before it makes a call that's yours. Say when to ask right in its prompt; when the agent needs you, the Automations row says Needs you and a notice brings its question. Answer with one click, or in your own words, and Claude Code picks up in the same conversation, remembering everything it read.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "run-agent-commands-in-one-click": {
    id: "Kyrp0XHf_70",
    name: "Run Commands From Claude Code & Codex Output in One Click — No More Copy-Paste",
    description:
      "Claude Code and Codex end their answers with commands to run: npm test, npm run dev, a clean reinstall. In lpm you don't copy them into another terminal: hover a command and click Run to see its output in a card, open a long-running one in a new tab, or ⌘-click it to run it straight away. Risky commands like rm -rf ask once more first.",
    uploadDate: "2026-10-30T09:00:00+00:00",
  },
  "sync-ignored-files": {
    id: "S0NgdCHmof8",
    name: "Sync Ignored Files in lpm: Keep Your .env the Same on Every Computer",
    description:
      "Git leaves your .env files, local config and certificates behind, so a second computer can't run the project. Sync Ignored Files in lpm copies what git ignores between your computers, shows what differs key by key, and keeps the ticked files the same from then on.",
    uploadDate: "2026-10-27T09:00:00+00:00",
  },
  "lpm-in-3-minutes": {
    id: "hM9ArXSLITo",
    name: "lpm in 3 Minutes: Dev Servers, Claude Code and Codex in One Window",
    description:
      "A three-minute tour of lpm, the desktop app that runs your local dev servers and AI coding agents like Claude Code and Codex in one window. Start a whole stack in one click, free a busy port, ask two agents side by side, run them in parallel copies of a project, then review and commit the best result.",
    uploadDate: "2026-10-28T09:00:00+00:00",
  },
  "stop-mac-sleeping-while-agents-run": {
    id: "a24mYAVAZQU",
    name: "Stop Your Mac Sleeping While Coding Agents Run",
    description:
      "Stop your Mac sleeping while coding agents run: lpm's Keep awake keeps your Mac awake while Claude Code, Codex or any other agent is working, then lets it sleep a few minutes after the last one finishes, so a long task never stops halfway because the Mac went to sleep.",
    uploadDate: "2026-11-02T09:00:00+00:00",
  },
  "switch-claude-account-mid-session": {
    id: "W0bAReCOh1Y",
    name: "Switch Claude Code Account Mid-Session Without Losing Your Conversation",
    description:
      "Move a running Claude Code session to another of your Claude accounts, without losing the conversation. Right-click a Claude tab in lpm, open Claude account and pick one with usage left; if Claude is still working, lpm interrupts the turn and carries it on there, in the same tab.",
    uploadDate: "2026-11-02T09:00:00+00:00",
  },
  "agents-other-computer": {
    id: "52ZBcHKb9AA",
    name: "Let Claude Code or Codex Run Commands and Copy Files on Your Other Mac or Server",
    description:
      "In the middle of a Claude Code session, hand the slow part to your other Mac: Claude commits on a new branch and pushes it, and with the computer picked by an at sign in lpm's prompt box, the Mac mini fetches that branch and runs the full test suite in the background with lpm exec while Claude keeps working on your laptop. You allow each step.",
    uploadDate: "2026-11-04T09:00:00+00:00",
  },
  "manage-claude-code-codex-skills": {
    id: "GY0USUZz2ZM",
    name: "Manage Claude Code and Codex Skills in One Place",
    description:
      "Claude Code reads skills from one folder and Codex from another. In lpm you write a skill once, run it in both agents as a real skill, and manage every skill you have in one list: create and run skills, save a prompt as a skill, project and global lists, folders, skills made somewhere else, import, search and Keep out of Git.",
    uploadDate: "2026-11-04T09:00:00+00:00",
  },
  "organize-claude-code-codex-skills-folders": {
    id: "MI_GqFpr6ms",
    name: "How to Organize Claude Code and Codex Skills in Folders",
    description:
      "A dozen skills in one long slash menu is hard to scan. In lpm you sort Claude Code and Codex skills into folders: make a folder, drag skills in one at a time or several at once, nest folders, and see them as headings in the slash menu of both agents.",
    uploadDate: "2026-11-05T09:00:00+00:00",
  },
  "six-action-button-ideas": {
    id: "5VWI8ln_zAQ",
    name: "6 Action Button Ideas for lpm: Live Charts on Your Buttons",
    description:
      "Six ideas for lpm's action buttons, each with a live number on the button and a chart when you point at it, and how to build one with Claude Code from a single prompt.",
    uploadDate: "2026-11-06T09:00:00+00:00",
  },
  "archive-projects": {
    id: "aJLIUPsDN1c",
    name: "How to Archive Projects in lpm (and Free Up Disk Space)",
    description:
      "Archive the projects you're done with in lpm, and free the disk space they hold. Right-click a project and pick Archive project, find it later under More, Archive with the space its folder takes, move node_modules and build folders from every archived project to the Trash at once, and unarchive a project set up as it was.",
    uploadDate: "2026-11-18T09:00:00+00:00",
  },
  "claude-code-codex-video-answers": {
    id: "JRf26eXi_ik",
    name: "Any AI Coding Agent Can Answer with a Video: lpm's Video Request Mode",
    description:
      "In lpm, your coding agent can answer a prompt with a short narrated video instead of text. Turn on Video in the composer and ask as usual: the one-time setup, asking Claude Code and playing its video inside lpm, asking Codex the same question, and putting the audience and length in the prompt.",
    uploadDate: "2026-11-20T09:00:00+00:00",
  },
  "claude-code-codex-nano-banana-images": {
    id: "wchpqSE2PRg",
    name: "Generate Images in Claude Code and Codex with Nano Banana",
    description:
      "In lpm, Claude Code and Codex can make images with Nano Banana: ask in plain words, add your Google Gemini key from the card lpm shows, open the image in lpm with the model, cost and prompt it was made with, ask Codex for Nano Banana Pro and allow a whole project, and set keys, approval and a daily limit in Settings.",
    uploadDate: "2026-11-20T09:00:00+00:00",
  },
  "mini-apps": {
    id: "BSkOBv56AcI",
    name: "Mini Apps in lpm: Your Own Dashboards, One Click Away",
    description:
      "Mini apps in lpm turn your project's data into a page of your own that opens in a tab with one click: peek at it from the button's hover card, open the full page, refresh its data, keep it running while you switch tabs, ask Claude Code to build a new one, and open it full screen in lpm Link on your phone.",
    uploadDate: "2026-11-21T09:00:00+00:00",
  },
  "project-rows": {
    id: "4wywPQufylo",
    name: "Customize Project Rows in lpm: Branch, PR and Changes at a Glance",
    description:
      "Choose what each project row in lpm's sidebar shows: the Git branch, the pull request and its checks, lines changed, the last commit, unpushed commits, ports and more. Drag details onto a real copy of the row, on up to four lines, left or right.",
    uploadDate: "2026-11-22T09:00:00+00:00",
  },
  "talk-start-agent": {
    id: "EOjNrue4WD8",
    name: "Talk in lpm: Put an Agent to Work With One Sentence",
    description:
      "Say one sentence in lpm, like \"in a duplicate of saas-app, add dark mode to the settings page\", check the three-line plan it makes, and approve: lpm makes the copy, starts Claude Code in it and sends the task. Type the sentence instead, pick a project when you didn't name one, or do it all from your iPhone with lpm Link.",
    uploadDate: "2026-11-28T09:00:00+00:00",
  },
  "two-claude-accounts-chrome": {
    id: "ArWuXIQ_ddU",
    name: "How to Use 2 Claude Code Accounts with Chrome in lpm",
    description:
      "Give each Claude account its own Chrome, so a project on your second account can open and test pages in a browser too. Add the account in lpm, pick it for a project from its right-click menu, make a Chrome profile with the Claude extension signed in to the same account, then type /chrome and choose Turn on by default.",
    uploadDate: "2026-11-29T09:00:00+00:00",
  },
  todos: {
    id: "-NWRB1Qi5Ro",
    name: "To-dos in lpm: Save Work for Later, Then Hand It to Claude Code or Codex",
    description:
      "Keep the work you want done later in lpm's To-dos, for every project, then hand each one to an AI coding agent like Claude Code or Codex with one click: save a prompt as a to-do, plan what's up next, run it in a new tab or in duplicates side by side, and review what the agent did.",
    uploadDate: "2026-12-02T09:00:00+00:00",
  },
  "project-about": {
    id: "Iwvyw-PbeRI",
    name: "Project About in lpm: Keep Each Copy's Ticket and Links in the Sidebar",
    description:
      "Give every project and copy in lpm an About: a short note on what it's for, with its Jira ticket, Slack thread and GitHub pull request one click away as site icons in the sidebar, and the whole note a hover away.",
    uploadDate: "2026-12-02T09:00:00+00:00",
  },
  "chat-mode": {
    id: "oTP6osD_7K4",
    name: "Chat Mode in lpm: Read Claude Code and Codex as a Conversation",
    description:
      "lpm can show a Claude Code tab as a chat instead of a terminal: start a prompt in the terminal, switch to the chat mid-run, send the next prompt and answer Claude's question with a click, then read the same kind of chat on your phone in lpm Link.",
    uploadDate: "2026-12-03T09:00:00+00:00",
  },
  "lpm-read-aloud": {
    id: "udCe4e3vP3k",
    name: "Read Aloud in lpm: Hear Claude Code's Answers in the Chat",
    description:
      "lpm can read a coding agent's answer out loud in its chat view: click Read aloud under Claude Code's reply, and lpm reads it in a voice made on your Mac, marking the sentence and the word you're hearing.",
    uploadDate: "2026-12-04T09:00:00+00:00",
  },
  "project-notifications": {
    id: "eJyedRCZsWs",
    name: "Quiet a Noisy Project in lpm: Per-Project Notifications, Timed Mutes and Custom Sounds",
    description:
      "Running agents in several projects at once? Choose how much each one tells you, mute a noisy one for a while, and give each a sound of its own, even your own file.",
    uploadDate: "2026-12-06T09:00:00+00:00",
  },
  "claude-code-codex-apple-watch": {
    id: "Pzxf6uRMTrc",
    name: "Answer Claude Code or Codex from your Apple Watch",
    description:
      "Approve Claude Code's permission prompts, answer Codex's questions and reply to finished agents from your Apple Watch, with lpm and lpm Link.",
    uploadDate: "2026-12-08T09:00:00+00:00",
  },
  "claude-code-video-answer-chat": {
    id: "THBbxadALVQ",
    name: "Ask Claude in the lpm Terminal, Get a Video Back",
    description:
      "Ask Claude Code a question in lpm's terminal and get the answer back as a short narrated video, playing right in the chat.",
    uploadDate: "2026-12-09T09:00:00+00:00",
  },
  "claude-code-cost-per-answer": {
    id: "kPiPnZyB7J0",
    name: "See the Cost and Tokens of Every Claude Code and Codex Answer in lpm",
    description:
      "See how many tokens each Claude Code or Codex answer used and what it would cost, right under the reply in lpm's chat.",
    uploadDate: "2026-12-09T09:00:00+00:00",
  },
  "claude-code-website-login": {
    id: "voJdyeR5G9k",
    name: "Let Claude Code and Codex Log In to Websites Without Seeing Your Password",
    description:
      "Let Claude Code and Codex sign in to websites like Sentry, Linear or GitHub when a session expires, without ever pasting your password into the chat.",
    uploadDate: "2026-12-09T09:00:00+00:00",
  },
  "lpm-board-every-agent": {
    id: "eSthfTnolZg",
    name: "See All Your AI Coding Agents at Once (Claude Code, Codex & More)",
    description:
      "Run Claude Code, Codex, Gemini, OpenCode and other AI coding agents in parallel, and see all of them on a single board: who needs you, who's working, who's done. Here, sixteen at once.",
    uploadDate: "2026-12-10T09:00:00+00:00",
  },
  "lpm-agent-kanban": {
    id: "5ywd3YtNf8A",
    name: "A Kanban Board for Your AI Coding Agents (Claude Code, Codex) | lpm",
    description:
      "A kanban board for your AI coding agents: see which agent needs you, which is still working, what's left to review and to ship, and what's done.",
    uploadDate: "2026-12-13T09:00:00+00:00",
  },
  "claude-code-codex-multiple-computers": {
    id: "TfRiVOWrGQo",
    name: "Let Claude Code and Codex Use Multiple Computers for Heavy Builds and Tests",
    description:
      "Let Claude Code and Codex run heavy builds and test suites on more than one computer, so your own Mac stays free while they work.",
    uploadDate: "2026-12-16T09:00:00+00:00",
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    id: "zQoeNveyx-Q",
    name: "Found a Bug in lpm? Let Your Agent Fix It",
    description:
      "Found a bug in lpm? Describe it in Support & Feedback, and your own Claude Code, Codex, Gemini or OpenCode finds the cause, proves it with a test, fixes it and opens the pull request.",
    uploadDate: "2026-12-19T09:00:00+00:00",
  },
  "lpm-full-tutorial": {
    id: "DN3ofCAi9uk",
    name: "lpm Tutorial in 8 Minutes: Run Claude Code and Codex in Parallel",
    description:
      "One message to Claude Code starts six jobs at once, each in its own copy of your project. See how to follow every agent on one screen, compare the results side by side, and carry on from your phone.",
    uploadDate: "2026-12-20T09:00:00+00:00",
  },
  "lpm-run-heavy-work-on": {
    id: "wBPfwVvk14Y",
    name: "Make Claude Code and Codex Faster with Your Other Computers",
    description:
      "Claude Code and Codex spend a lot of their time waiting for your tests and builds. Connect your other computers to share that work, and your agents finish sooner.",
    uploadDate: "2026-12-25T09:00:00+00:00",
  },
  "mac-storage-full": {
    id: "xW-XbPxwmZY",
    name: "Mac Storage Full? Free Up Space from Xcode, Docker & node_modules",
    description:
      "Mac storage full? If you write code, Xcode DerivedData, Docker's build cache, node_modules and old simulators may be taking the space. See what is safe to delete and free up space on your Mac without losing your code.",
    uploadDate: "2026-12-26T09:00:00+00:00",
  },
  "claude-code-codex-video-reply": {
    id: "cMpDHIUvYr0",
    name: "Claude Code and Codex Reply with a Video Instead of Text",
    description:
      "Click Video in lpm, and Claude Code or Codex replies with a short narrated explainer video instead of a wall of text. Ask for one before you send, or turn an answer you already have into a video, and pick its quality and how deep it goes.",
    uploadDate: "2026-12-26T09:00:00+00:00",
  },
} as const;

export type YouTubeLessonId = keyof typeof LESSONS;

export const YOUTUBE_LESSON_COUNT = Object.keys(LESSONS).length;

export type YouTubeLesson = (typeof LESSONS)[YouTubeLessonId];

export const youtubeLesson = (id: YouTubeLessonId): YouTubeLesson =>
  LESSONS[id];

export const youtubeWatchUrl = (videoId: string): string =>
  `https://www.youtube.com/watch?v=${videoId}`;

export const youtubeEmbedUrl = (videoId: string): string =>
  `https://www.youtube-nocookie.com/embed/${videoId}`;

export const youtubeThumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
