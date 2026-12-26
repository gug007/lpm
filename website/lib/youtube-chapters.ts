import type { YouTubeLessonId } from "./youtube-lessons";

export type LessonChapters = {
  seconds: number;
  chapters: readonly (readonly [start: number, name: string])[];
};

// Length and chapter list from each video's YouTube page.
export const LESSON_CHAPTERS: Record<YouTubeLessonId, LessonChapters> = {
  "add-project": {
    seconds: 129,
    chapters: [
      [0, "Two ways to add a project"],
      [25, "Open a folder"],
      [48, "Clone a repository"],
      [92, "Ask Claude Code about it"],
    ],
  },
  "start-project": {
    seconds: 111,
    chapters: [
      [0, "Start a dev server"],
      [27, "Watch it run, then stop it"],
      [50, "Several services"],
      [66, "Start them all"],
      [84, "Start just one, then open it"],
    ],
  },
  "edit-services": {
    seconds: 129,
    chapters: [
      [0, "Intro"],
      [28, "Edit a service"],
      [43, "Set the port"],
      [67, "Add a service"],
      [92, "Start both"],
      [108, "See it running"],
    ],
  },
  "add-action": {
    seconds: 141,
    chapters: [
      [0, "Intro"],
      [12, "Add an action"],
      [47, "Choose how it runs"],
      [70, "Run it"],
      [91, "Start from a suggestion"],
      [116, "Move, edit or delete"],
    ],
  },
  "switch-profiles": {
    seconds: 109,
    chapters: [
      [0, "Why profiles"],
      [31, "What a profile is"],
      [46, "Add a profile"],
      [68, "Switch profiles"],
      [84, "Switch back"],
    ],
  },
  "parallel-agents": {
    seconds: 112,
    chapters: [
      [0, "One folder, one agent at a time"],
      [19, "Duplicate the project"],
      [36, "Give each copy an agent and a task"],
      [57, "Create the copies"],
      [72, "Watch them side by side"],
      [86, "When they're done"],
    ],
  },
  "multiple-accounts": {
    seconds: 130,
    chapters: [
      [0, "Two Claude accounts on one Mac"],
      [22, "Add a second account"],
      [54, "Pick an account per project"],
      [67, "Two accounts at once"],
      [99, "Switch when one runs low"],
    ],
  },
  "accounts-switching": {
    seconds: 131,
    chapters: [
      [0, "Two accounts, one running low"],
      [27, "Turn on switching"],
      [53, "Turn order and the 90% rule"],
      [81, "Watch it switch"],
      [112, "When the week resets"],
    ],
  },
  "codex-statusline": {
    seconds: 124,
    chapters: [
      [0, "Intro"],
      [14, "The default status line"],
      [28, "Open the Codex status line settings"],
      [41, "Pick the Usage layout"],
      [60, "Make it yours"],
      [81, "See it in a new Codex session"],
      [102, "Watch it update"],
    ],
  },
  "claude-statusline": {
    seconds: 128,
    chapters: [
      [0, "Intro"],
      [12, "What Claude Code shows by default"],
      [32, "Turn on the status line"],
      [55, "How to read it"],
      [84, "Make it yours"],
      [98, "No restart needed"],
    ],
  },
  "review-code-changes": {
    seconds: 99,
    chapters: [
      [0, "Ask Claude for a change"],
      [31, "See every change in one view"],
      [52, "One file at a time"],
      [65, "Undo one file, commit the rest"],
    ],
  },
  "action-zones": {
    seconds: 159,
    chapters: [
      [0, "A header out of room"],
      [26, "Make a zone"],
      [68, "Add layers"],
      [115, "Fold it into one button"],
      [133, "Change or remove a zone"],
    ],
  },
  "connect-iphone": {
    seconds: 172,
    chapters: [
      [0, "Intro"],
      [11, "Turn on Remote control"],
      [27, "Set up Built-in Tailscale"],
      [76, "Pair the iPhone"],
      [100, "Run Claude Code from the iPhone"],
      [137, "Use it away from home"],
    ],
  },
  "create-an-automation": {
    seconds: 131,
    chapters: [
      [0, "Open the editor"],
      [18, "What it does"],
      [45, "Where it runs"],
      [73, "When it runs"],
      [89, "Run it now"],
    ],
  },
  "run-any-ai-coding-agent": {
    seconds: 80,
    chapters: [
      [0, "Claude Code and Codex, built in"],
      [17, "Add any agent as an action"],
      [35, "Run them side by side"],
      [54, "Every agent in the sidebar"],
    ],
  },
  "auto-pull-complete-guide": {
    seconds: 128,
    chapters: [
      [0, "Intro"],
      [13, "New commits"],
      [24, "Turn it on"],
      [48, "Undo a pull"],
      [66, "When it waits"],
      [89, "Choose which projects pull"],
    ],
  },
  "dynamic-action-labels": {
    seconds: 119,
    chapters: [
      [0, "Intro"],
      [13, "Variables in a label"],
      [49, "It updates by itself"],
      [67, "Show what a command prints"],
      [97, "When labels refresh"],
    ],
  },
  "share-terminal-in-browser": {
    seconds: 115,
    chapters: [
      [0, "Intro"],
      [10, "Share a tab"],
      [29, "Join from a browser"],
      [50, "Watch it live"],
      [69, "Let them type"],
      [88, "Stop sharing"],
    ],
  },
  "claude-code-codex-remote-server": {
    seconds: 120,
    chapters: [
      [0, "Two ways to add a server"],
      [38, "Connect the server"],
      [61, "Add a project on the server"],
      [75, "Claude Code and Codex on the server"],
    ],
  },
  "keep-agents-running-on-server": {
    seconds: 107,
    chapters: [
      [0, "Intro"],
      [11, "Why a server"],
      [22, "Connect the server"],
      [38, "Start the agents"],
      [56, "Close the laptop"],
      [75, "Come back"],
    ],
  },
  "automations-that-ask-you-first": {
    seconds: 136,
    chapters: [
      [0, "Intro"],
      [11, "Tell it when to ask"],
      [45, "It asks"],
      [80, "Answer with a click"],
      [97, "Answer in your own words"],
      [119, "Good to know"],
    ],
  },
  "run-agent-commands-in-one-click": {
    seconds: 82,
    chapters: [
      [0, "Intro"],
      [11, "Ask Claude Code"],
      [22, "Click to run"],
      [42, "Codex too"],
      [60, "Risky commands"],
    ],
  },
  "sync-ignored-files": {
    seconds: 98,
    chapters: [
      [0, "Intro"],
      [12, "Why sync them"],
      [25, "Pick the files"],
      [62, "Sync"],
      [75, "Check the Mac mini"],
    ],
  },
  "lpm-in-3-minutes": {
    seconds: 199,
    chapters: [
      [0, "Start your whole stack in one click"],
      [39, "Free a busy port in one click"],
      [64, "Claude Code and Codex, side by side"],
      [84, "Make a one-click button while agents work"],
      [113, "Run agents in parallel copies"],
      [142, "Keep the best, review and commit"],
      [169, "Automations, servers and your phone"],
    ],
  },
  "stop-mac-sleeping-while-agents-run": {
    seconds: 126,
    chapters: [
      [0, "Intro"],
      [13, "The Keep awake menu"],
      [50, "While an agent works"],
      [85, "For a set time"],
      [105, "Until you turn it off"],
    ],
  },
  "switch-claude-account-mid-session": {
    seconds: 70,
    chapters: [
      [0, "Intro"],
      [11, "Start on one account"],
      [30, "Switch mid-turn"],
      [46, "Keep the conversation"],
    ],
  },
  "agents-other-computer": {
    seconds: 112,
    chapters: [
      [0, "Intro"],
      [10, "A session in progress"],
      [34, "Hand it off"],
      [62, "You approve each step"],
      [77, "Both at once"],
      [94, "Keep going there"],
    ],
  },
  "manage-claude-code-codex-skills": {
    seconds: 421,
    chapters: [
      [0, "Intro"],
      [15, "Open Skills"],
      [40, "Write a skill"],
      [86, "Run it in Claude Code"],
      [111, "The same skill in Codex"],
      [160, "Save a prompt as a skill"],
      [198, "Global skills"],
      [221, "Folders"],
      [251, "Skills made somewhere else"],
      [298, "Import old commands"],
      [314, "Find and pick skills"],
      [343, "Right-click a skill"],
      [384, "On your other devices"],
    ],
  },
  "organize-claude-code-codex-skills-folders": {
    seconds: 219,
    chapters: [
      [0, "Intro"],
      [24, "Make a folder"],
      [50, "Other ways to move skills"],
      [84, "Folders inside folders"],
      [108, "Skills you made elsewhere"],
      [131, "Keep it tidy"],
      [141, "Nothing moves on disk"],
      [157, "The slash menu"],
      [189, "On your other devices"],
    ],
  },
  "six-action-button-ideas": {
    seconds: 172,
    chapters: [
      [0, "Intro"],
      [28, "Bundle size"],
      [51, "Orders today"],
      [68, "Tests"],
      [81, "Server health"],
      [97, "Open issues"],
      [108, "Build one with Claude Code"],
    ],
  },
  "archive-projects": {
    seconds: 115,
    chapters: [
      [0, "Archive a project"],
      [46, "The Archive page"],
      [65, "Free up disk space"],
      [94, "Unarchive"],
    ],
  },
  "claude-code-codex-video-answers": {
    seconds: 147,
    chapters: [
      [0, "What it is"],
      [23, "Set up once"],
      [38, "Ask Claude Code"],
      [86, "Ask Codex"],
      [120, "Add details"],
    ],
  },
  "claude-code-codex-nano-banana-images": {
    seconds: 146,
    chapters: [
      [0, "What it does"],
      [11, "Ask Claude Code"],
      [24, "Add your key"],
      [50, "See the image"],
      [75, "Ask Codex"],
      [106, "Settings"],
    ],
  },
  "mini-apps": {
    seconds: 87,
    chapters: [
      [0, "What a mini app is"],
      [16, "Peek, then open"],
      [52, "Make your own"],
      [72, "On your phone"],
    ],
  },
  "project-rows": {
    seconds: 82,
    chapters: [
      [0, "What a project row can show"],
      [10, "Open the row builder"],
      [24, "Start from a preset"],
      [37, "Arrange the details"],
      [63, "Fine-tune and finish"],
    ],
  },
  "talk-start-agent": {
    seconds: 145,
    chapters: [
      [0, "Say it"],
      [33, "Check the plan"],
      [62, "Run it"],
      [79, "Type it, pick a project"],
      [107, "On your iPhone"],
    ],
  },
  "two-claude-accounts-chrome": {
    seconds: 158,
    chapters: [
      [0, "Why it needs setup"],
      [21, "Step 1: Add the account to lpm"],
      [54, "Step 2: Pick it for a project"],
      [71, "Step 3: Give it a Chrome profile"],
      [102, "Step 4: Turn Chrome on"],
      [136, "Result"],
    ],
  },
  todos: {
    seconds: 125,
    chapters: [
      [0, "What to-dos are for"],
      [10, "Save a prompt for later"],
      [25, "See all your to-dos"],
      [46, "Add a to-do"],
      [69, "Run it with an agent"],
      [89, "Review and finish"],
      [106, "Run several at once"],
    ],
  },
  "project-about": {
    seconds: 103,
    chapters: [
      [0, "What About is for"],
      [11, "Add an About to a copy"],
      [41, "Open and read its links"],
      [53, "Change it later"],
      [74, "Name each link"],
    ],
  },
  "chat-mode": {
    seconds: 134,
    chapters: [
      [0, "What chat mode is"],
      [14, "Start in the terminal"],
      [34, "Switch to chat"],
      [73, "Send the next prompt"],
      [88, "Answer from the chat"],
      [100, "On your phone"],
    ],
  },
  "lpm-read-aloud": {
    seconds: 106,
    chapters: [
      [0, "Start a reading"],
      [36, "Follow along"],
      [61, "Read from any word"],
      [82, "Stop"],
    ],
  },
  "project-notifications": {
    seconds: 95,
    chapters: [
      [0, "How much a project tells you"],
      [26, "A sound of its own"],
      [46, "Mute for a while"],
      [75, "All in one place"],
    ],
  },
  "claude-code-codex-apple-watch": {
    seconds: 107,
    chapters: [
      [0, "Needs you"],
      [29, "Permissions"],
      [43, "Questions and replies"],
      [61, "Start new work"],
      [80, "Watch face and setup"],
    ],
  },
  "claude-code-video-answer-chat": {
    seconds: 102,
    chapters: [
      [0, "Start Claude Code"],
      [21, "Turn on Video and ask"],
      [47, "Claude makes the video"],
      [70, "Watch it"],
    ],
  },
  "claude-code-cost-per-answer": {
    seconds: 118,
    chapters: [
      [0, "Ask Claude"],
      [27, "Turn on tokens and cost"],
      [66, "See the full breakdown"],
      [94, "Codex too"],
    ],
  },
  "claude-code-website-login": {
    seconds: 130,
    chapters: [
      [0, "Why lpm signs in for your agents"],
      [15, "Save a login"],
      [63, "Claude signs in"],
      [99, "See and stop sign-ins"],
    ],
  },
  "lpm-board-every-agent": {
    seconds: 94,
    chapters: [
      [0, "Intro"],
      [17, "The board"],
      [28, "Status"],
      [41, "Find and answer"],
      [54, "All projects and chat"],
      [73, "View"],
    ],
  },
  "lpm-agent-kanban": {
    seconds: 123,
    chapters: [
      [0, "The board"],
      [30, "Needs you"],
      [45, "To review"],
      [68, "To ship"],
      [103, "Done"],
    ],
  },
  "claude-code-codex-multiple-computers": {
    seconds: 143,
    chapters: [
      [0, "Connect your computers"],
      [26, "See which computers help"],
      [39, "Split a test suite"],
      [92, "Choose who does the work"],
      [116, "Build with Codex"],
    ],
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    seconds: 92,
    chapters: [
      [0, "Intro"],
      [13, "Tell support"],
      [38, "Let your agent work"],
      [62, "Send the fix"],
    ],
  },
  "lpm-full-tutorial": {
    seconds: 466,
    chapters: [
      [0, "What you can do with lpm"],
      [20, "Meet lpm"],
      [48, "Add a project"],
      [68, "Start your services"],
      [89, "Run Claude Code and Codex"],
      [126, "Follow every agent"],
      [143, "Give agents their own copy"],
      [171, "One message, six copies"],
      [226, "Compare the designs"],
      [264, "Review and ship"],
      [292, "One-click actions and mini apps"],
      [310, "To-dos, automations and plan limits"],
      [338, "Use your other Macs"],
      [367, "Pair your phone"],
      [394, "Carry on from your phone"],
      [443, "Try it yourself"],
    ],
  },
  "lpm-run-heavy-work-on": {
    seconds: 124,
    chapters: [
      [0, "Connect your other computers"],
      [18, "See the time you saved"],
      [42, "Follow or stop a command"],
      [66, "See what waits and what's done"],
      [89, "Choose who helps"],
    ],
  },
  "mac-storage-full": {
    seconds: 134,
    chapters: [
      [0, "Why your Mac storage is full"],
      [17, "Find what takes the space"],
      [31, "Clear Xcode build files"],
      [54, "Clear node_modules and Docker"],
      [77, "Free up the space"],
      [107, "Clean up automatically"],
      [119, "Try it on your Mac"],
    ],
  },
  "claude-code-codex-video-reply": {
    seconds: 126,
    chapters: [
      [0, "Two Video buttons"],
      [25, "Low, Normal or High"],
      [43, "Ask for a video"],
      [56, "Watch it being made"],
      [78, "Turn an answer into a video"],
      [105, "Play it and ask"],
    ],
  },
};
