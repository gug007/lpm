import { youtubeLesson, type YouTubeLessonId } from "@/lib/youtube-lessons";

type LessonSearch = {
  // Only where the video's own title is too long for a search result.
  title?: string;
  // 100 to 160 characters: what a search result shows in full.
  description: string;
};

// What a search result says about each lesson page. The YouTube title and
// description stay on the page and in its video markup.
const LESSON_SEARCH: Record<YouTubeLessonId, LessonSearch> = {
  "add-project": {
    title: "Add Your First Project in lpm: Open or Clone a Repo",
    description:
      "Open a folder you already have or paste a Git URL to clone one. lpm finds the dev server in package.json, so the project is ready to start.",
  },
  "start-project": {
    title: "Start and Stop Your Dev Server in lpm with One Click",
    description:
      "Start and stop your local dev server with one button. lpm reads package.json or a Procfile when you add the folder, so there is no config to write.",
  },
  "edit-services": {
    description:
      "Fix a service lpm found in your project, set its port and what happens when that port is busy, add one it missed, then start them all with one click.",
  },
  "add-action": {
    description:
      "Turn a command you keep typing into a button in lpm. Name it, paste the command, choose how it runs, and read the output in a card under the button.",
  },
  "switch-profiles": {
    description:
      "Save the services you use every day as a profile in lpm, then switch a running project between profiles with one click and no config file.",
  },
  "parallel-agents": {
    title: "Run Claude Code and Codex in Parallel Copies with lpm",
    description:
      "Duplicate a project into two, three or more copies in lpm, give each its own Claude Code or Codex agent and task, and watch them work side by side.",
  },
  "multiple-accounts": {
    description:
      "Keep several Claude Code logins on one Mac without /logout. Each project picks its account, and lpm shows the 5-hour and weekly limits of every one.",
  },
  "accounts-switching": {
    title: "Switch Claude Code Accounts Automatically at a Limit",
    description:
      "Let lpm move new Claude Code sessions to your next account when one nears its 5-hour or weekly limit, then back to the first once that limit resets.",
  },
  "codex-statusline": {
    description:
      "Show the context left and your 5-hour and weekly limits in the Codex CLI status line. Set it up in lpm's visual editor, with no config.toml to edit.",
  },
  "claude-statusline": {
    description:
      "Add a Claude Code statusline that shows the context left and your 5-hour and weekly usage. Pick a layout in lpm, and open sessions update right away.",
  },
  "review-code-changes": {
    description:
      "See every change Claude Code made as a diff next to the terminal. Read each line, undo a file you don't want, and commit the rest in the same window.",
  },
  "action-zones": {
    description:
      "Too many buttons in your lpm header? Group them in a framed zone up to three rows tall, flip between named layers, or fold the zone into one button.",
  },
  "connect-iphone": {
    title: "Run Claude Code from Your iPhone with lpm Link",
    description:
      "Run Claude Code on your Mac from your iPhone, at home or on cellular. Turn on Remote control, set up Built-in Tailscale, pair, and send a prompt.",
  },
  "create-an-automation": {
    description:
      "Have an AI agent check your code on a schedule. Write the prompt, pick the agent, model and project in lpm, set the time, and read what each run found.",
  },
  "run-any-ai-coding-agent": {
    title: "Run Any AI Coding Agent in lpm: Claude Code, Codex, Cursor",
    description:
      "Claude Code and Codex are built into lpm. Add Cursor, Gemini CLI, OpenCode or any other terminal agent as a button, and run them side by side.",
  },
  "auto-pull-complete-guide": {
    description:
      "Let lpm pull your teammates' commits by itself. It only fast-forwards, waits while you have changes or an agent is working, and every pull has an undo.",
  },
  "dynamic-action-labels": {
    description:
      "Show live information on lpm's buttons: your last Git tag and its age, the next version, or the first line any command prints, all set in the form.",
  },
  "share-terminal-in-browser": {
    title: "Share Your Claude Code Terminal in Any Browser",
    description:
      "Send a link to a Claude Code terminal tab. People follow it live in their browser with nothing to install, and type in it only once you let them.",
  },
  "claude-code-codex-remote-server": {
    description:
      "Run Claude Code and Codex on a Linux server from your Mac. Type your ssh address, lpm installs itself there, and the server's projects open like local.",
  },
  "keep-agents-running-on-server": {
    title: "Keep Claude Code Running When You Close Your Laptop",
    description:
      "Close your laptop and Claude Code stops. Run it on a Mac mini or Linux server with lpm instead, shut the lid, and come back to finished work.",
  },
  "automations-that-ask-you-first": {
    title: "AI Automations That Ask You First, Then Keep Going",
    description:
      "Let an lpm automation stop and ask before it makes a call that's yours. Answer with a click or in your own words, and Claude Code picks up where it was.",
  },
  "run-agent-commands-in-one-click": {
    title: "Run Commands from Claude Code Output in One Click",
    description:
      "Stop copying commands out of Claude Code and Codex. Hover one in lpm and click Run, or ⌘-click it. Risky ones like rm -rf ask once more first.",
  },
  "sync-ignored-files": {
    title: "Sync .env and Other Ignored Files Between Computers in lpm",
    description:
      "Git leaves .env files behind, so your second computer can't run the project. lpm copies ignored files across, shows what differs, and keeps them the same.",
  },
  "lpm-in-3-minutes": {
    title: "lpm in 3 Minutes: Dev Servers, Claude Code and Codex",
    description:
      "A three-minute tour of lpm: start a whole stack in one click, free a busy port, run Claude Code and Codex in parallel copies, then review and commit.",
  },
  "stop-mac-sleeping-while-agents-run": {
    description:
      "Keep your Mac awake while Claude Code, Codex or any other agent is working. lpm lets it sleep again a few minutes after the last agent finishes.",
  },
  "switch-claude-account-mid-session": {
    title: "Switch Claude Code Accounts Without Losing Your Session",
    description:
      "Move a running Claude Code session to another account and keep the conversation. Right-click the tab in lpm and pick an account with usage left.",
  },
  "agents-other-computer": {
    title: "Let Claude Code Run Commands on Your Other Computer",
    description:
      "Hand slow work to another Mac in the middle of a Claude Code session. It pushes a branch, and the other computer runs the full test suite meanwhile.",
  },
  "manage-claude-code-codex-skills": {
    description:
      "Write a skill once and use it in both Claude Code and Codex. lpm lists every skill you have, with folders, import, search and project or global scope.",
  },
  "organize-claude-code-codex-skills-folders": {
    description:
      "Sort a long list of Claude Code and Codex skills into folders in lpm. Drag them in, nest folders, and see them as headings in both slash menus.",
  },
  "six-action-button-ideas": {
    description:
      "Six ideas for lpm buttons that show a live number, with a chart when you point at them, and how to build one with Claude Code from a single prompt.",
  },
  "archive-projects": {
    description:
      "Archive projects you're done with in lpm, move their node_modules and build folders to the Trash at once, and bring any project back as it was.",
  },
  "claude-code-codex-video-answers": {
    title: "Get a Video Answer from Claude Code or Codex in lpm",
    description:
      "Turn on Video in lpm's prompt box and Claude Code or Codex answers with a short narrated video. See the setup, and how to set its length and audience.",
  },
  "claude-code-codex-nano-banana-images": {
    description:
      "Ask Claude Code or Codex for an image in plain words. Add your Google Gemini key in lpm, see each image's model, cost and prompt, and set a daily limit.",
  },
  "mini-apps": {
    description:
      "Turn your project's data into a page that opens in an lpm tab with one click. Ask Claude Code to build one, refresh it, and open it on your phone.",
  },
  "project-rows": {
    description:
      "Choose what each project row in lpm's sidebar shows: branch, pull request and checks, changed lines, last commit, ports and more, on up to four lines.",
  },
  "talk-start-agent": {
    description:
      "Say what you want in one sentence and check the short plan. lpm then copies the project, starts Claude Code in it and sends the task, from iPhone too.",
  },
  "two-claude-accounts-chrome": {
    description:
      "Give each Claude Code account its own Chrome profile, so projects on your second account can open and test pages too. Set up in lpm, step by step.",
  },
  todos: {
    title: "To-dos in lpm: Queue Work for Claude Code or Codex",
    description:
      "Save prompts as to-dos for every project in lpm, plan what's up next, then hand one to Claude Code or Codex in a new tab or in copies side by side.",
  },
  "project-about": {
    title: "Project Notes in lpm: Keep Each Copy's Ticket and Links",
    description:
      "Give every project and copy in lpm a short note, with its Jira ticket, Slack thread and GitHub pull request one click away in the sidebar.",
  },
  "chat-mode": {
    description:
      "Switch a Claude Code tab from terminal to chat in the middle of a run. Send prompts, answer questions with a click, and read the same chat on your phone.",
  },
  "lpm-read-aloud": {
    description:
      "Click Read aloud under Claude Code's reply and lpm speaks it in a voice made on your Mac, marking the sentence and the word as it goes.",
  },
  "project-notifications": {
    title: "Per-Project Notifications in lpm: Mutes and Custom Sounds",
    description:
      "Running agents in several projects? Choose how much each one tells you in lpm, mute a noisy one for a while, and give each project its own sound.",
  },
  "claude-code-codex-apple-watch": {
    description:
      "Approve Claude Code's permission prompts, answer Codex's questions and reply to finished agents from your Apple Watch, with lpm and lpm Link.",
  },
  "claude-code-video-answer-chat": {
    description:
      "Ask Claude Code a question in lpm's terminal and get the answer back as a short narrated video that plays right in the chat. See it done start to end.",
  },
  "claude-code-cost-per-answer": {
    title: "See the Cost and Tokens of Every Claude Code Answer",
    description:
      "See how many tokens each Claude Code or Codex answer used, and what it would cost, right under the reply in lpm's chat view, for every turn you send.",
  },
  "claude-code-website-login": {
    title: "Let Claude Code Sign In Without Seeing Your Password",
    description:
      "Let Claude Code and Codex sign in to sites like Sentry, Linear or GitHub when a session expires, without ever pasting your password into the chat.",
  },
  "lpm-board-every-agent": {
    title: "See All Your AI Coding Agents on One Board",
    description:
      "Run Claude Code, Codex, Gemini and OpenCode in parallel and follow them all on one board in lpm: who needs you, who is working and who is done.",
  },
  "lpm-agent-kanban": {
    title: "A Kanban Board for Your AI Coding Agents in lpm",
    description:
      "See on one kanban board which Claude Code or Codex agent needs you, which is still working, what's left to review and to ship, and what's done.",
  },
  "claude-code-codex-multiple-computers": {
    title: "Run Claude Code Builds and Tests on Another Computer",
    description:
      "Let Claude Code and Codex send heavy builds and test suites to your other computers through lpm, so your own Mac stays free while they work.",
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    description:
      "Describe an lpm bug in Support & Feedback, and your own Claude Code or Codex finds the cause, proves it with a test, fixes it and opens the pull request.",
  },
  "lpm-full-tutorial": {
    description:
      "One message to Claude Code starts six jobs, each in its own copy of your project. Follow every agent on one screen, compare results, and go on by phone.",
  },
  "lpm-run-heavy-work-on": {
    description:
      "Connect your other Mac or a Linux server in lpm, and Claude Code and Codex finish tests and builds sooner. See the time saved and what runs where.",
  },
  "mac-storage-full": {
    title: "Mac Storage Full? Clear Xcode, Docker and node_modules",
    description:
      "See how much space Xcode, Docker and node_modules take up on your Mac, clear what comes back by itself, and keep your code and Git history.",
  },
  "claude-code-codex-video-reply": {
    description:
      "Click Video before you ask Claude Code or Codex, or under an answer you already have, and watch it as a short narrated video. Pick its quality and depth.",
  },
};

export function lessonSearch(id: YouTubeLessonId): Required<LessonSearch> {
  const { title, description } = LESSON_SEARCH[id];
  return { title: title ?? youtubeLesson(id).name, description };
}
