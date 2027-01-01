import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";

type TopicId =
  | "get-started"
  | "buttons"
  | "agents"
  | "accounts"
  | "automations"
  | "devices";

type Topic = { id: TopicId; title: string; description: string };

const TOPICS: Topic[] = [
  {
    id: "get-started",
    title: "Get started",
    description: "Add a project, start its dev servers, and choose which ones run.",
  },
  {
    id: "buttons",
    title: "Buttons and actions",
    description: "Turn the commands you keep typing into buttons in the project header.",
  },
  {
    id: "agents",
    title: "AI coding agents and Git",
    description: "Run Claude Code, Codex and other agents side by side, then review and commit.",
  },
  {
    id: "accounts",
    title: "Claude accounts and limits",
    description: "Several Claude accounts on one computer, and statuslines that show what's left.",
  },
  {
    id: "automations",
    title: "Automations",
    description: "Prompts and commands that run on a schedule, and ask you when they need to.",
  },
  {
    id: "devices",
    title: "Servers, phones and other computers",
    description: "Keep agents running on a server, drive them from your phone, and share a terminal.",
  },
];

// Every lesson has to be filed here, so a new one can't be left off the page.
const LESSONS: Record<
  YouTubeLessonId,
  // The line under the title on a card, short enough to fit there whole.
  { topic: TopicId; title: string; line: string }
> = {
  "lpm-in-3-minutes": {
    topic: "get-started",
    title: "lpm in 3 minutes",
    line: "A three-minute tour of the whole app.",
  },
  "add-project": {
    topic: "get-started",
    title: "Add your first project",
    line: "Open a folder, or clone a Git repository.",
  },
  "start-project": {
    topic: "get-started",
    title: "Start and stop your dev server",
    line: "One button starts it, and the same one stops it.",
  },
  "edit-services": {
    topic: "get-started",
    title: "Edit and add services",
    line: "Fix the one lpm found, and add one it missed.",
  },
  "switch-profiles": {
    topic: "get-started",
    title: "Run only the services you need",
    line: "Save a set of services, and switch in a click.",
  },
  "archive-projects": {
    topic: "get-started",
    title: "Archive projects and free disk space",
    line: "Put finished work away, and get the space back.",
  },
  "project-rows": {
    topic: "get-started",
    title: "Show branch, PR and changes on each row",
    line: "Pick what the sidebar shows for each project.",
  },
  "project-about": {
    topic: "get-started",
    title: "Note what each copy is for, with its links",
    line: "Keep its ticket and pull request a click away.",
  },
  "add-action": {
    topic: "buttons",
    title: "Turn any command into a button",
    line: "Name the command, then run it with a click.",
  },
  "dynamic-action-labels": {
    topic: "buttons",
    title: "Buttons that show live info",
    line: "Show your last release or a count in the name.",
  },
  "six-action-button-ideas": {
    topic: "buttons",
    title: "Six ideas for charts on your buttons",
    line: "A number on the button, a chart when you hover.",
  },
  "mini-apps": {
    topic: "buttons",
    title: "Open your own dashboard in a tab",
    line: "See your project's data on a page of your own.",
  },
  "action-zones": {
    topic: "buttons",
    title: "Stack buttons in rows and layers",
    line: "Frame a group of buttons, then fold it away.",
  },
  "run-any-ai-coding-agent": {
    topic: "agents",
    title: "Run any AI coding agent",
    line: "Add Cursor, Gemini CLI or another as a button.",
  },
  "parallel-agents": {
    topic: "agents",
    title: "Run agents in parallel copies",
    line: "Each copy gets its own agent and its own task.",
  },
  "run-agent-commands-in-one-click": {
    topic: "agents",
    title: "Run an agent's commands in one click",
    line: "Click Run on a command instead of copying it.",
  },
  "review-code-changes": {
    topic: "agents",
    title: "Review code changes",
    line: "Read each change as a diff, then commit.",
  },
  "auto-pull-complete-guide": {
    topic: "agents",
    title: "Pull from Git automatically",
    line: "Your teammates' commits come in by themselves.",
  },
  "claude-code-codex-video-answers": {
    topic: "agents",
    title: "Get an answer as a video",
    line: "The agent replies with a short narrated video.",
  },
  "claude-code-codex-nano-banana-images": {
    topic: "agents",
    title: "Make images with Nano Banana",
    line: "Ask for a picture in Claude Code or Codex.",
  },
  "multiple-accounts": {
    topic: "accounts",
    title: "Several Claude Code accounts",
    line: "Stay signed in to all, and pick one per project.",
  },
  "accounts-switching": {
    topic: "accounts",
    title: "Switch accounts before a limit",
    line: "When one runs low, new sessions use the next.",
  },
  "switch-claude-account-mid-session": {
    topic: "accounts",
    title: "Switch accounts mid-session",
    line: "Change account, and keep the conversation.",
  },
  "two-claude-accounts-chrome": {
    topic: "accounts",
    title: "Chrome on a second account",
    line: "Give each Claude account its own Chrome.",
  },
  "claude-statusline": {
    topic: "accounts",
    title: "Claude Code statusline",
    line: "See context and limits as you type.",
  },
  "codex-statusline": {
    topic: "accounts",
    title: "Codex statusline",
    line: "See context and limits under the prompt.",
  },
  "create-an-automation": {
    topic: "automations",
    title: "Create an automation",
    line: "An agent checks your code each weekday evening.",
  },
  "automations-that-ask-you-first": {
    topic: "automations",
    title: "Automations that ask you first",
    line: "The agent waits for your answer, then goes on.",
  },
  "connect-iphone": {
    topic: "devices",
    title: "Run Claude Code from your iPhone",
    line: "Pair lpm Link with your Mac, home or away.",
  },
  "claude-code-codex-remote-server": {
    topic: "devices",
    title: "Run agents on a remote server",
    line: "Its projects open on your Mac like local ones.",
  },
  "keep-agents-running-on-server": {
    topic: "devices",
    title: "Keep agents running with the laptop shut",
    line: "Put the work on a machine that's always on.",
  },
  "share-terminal-in-browser": {
    topic: "devices",
    title: "Share a terminal in a browser",
    line: "Send a link, and let people watch or type.",
  },
  "sync-ignored-files": {
    topic: "devices",
    title: "Sync .env and other ignored files",
    line: "Keep them the same on every computer.",
  },
  "stop-mac-sleeping-while-agents-run": {
    topic: "devices",
    title: "Keep your Mac awake while agents run",
    line: "It can sleep again once the last one is done.",
  },
  "agents-other-computer": {
    topic: "devices",
    title: "Hand work to your other computer",
    line: "It runs the tests while Claude keeps working.",
  },
  "manage-claude-code-codex-skills": {
    topic: "agents",
    title: "Manage skills in one place",
    line: "Write one once, run it in Claude Code and Codex.",
  },
  "organize-claude-code-codex-skills-folders": {
    topic: "agents",
    title: "Organize skills in folders",
    line: "Sort a long slash menu under clear headings.",
  },
  "talk-start-agent": {
    topic: "agents",
    title: "Start an agent with one sentence",
    line: "Say it, check the plan, and approve.",
  },
  todos: {
    topic: "agents",
    title: "Save work for later, then run it",
    line: "Give a saved prompt to an agent with one click.",
  },
  "chat-mode": {
    topic: "agents",
    title: "Read an agent's work as a chat",
    line: "Switch from terminal to chat, even mid-run.",
  },
  "lpm-read-aloud": {
    topic: "agents",
    title: "Hear an agent's answer read aloud",
    line: "Each word is marked as you hear it.",
  },
  "project-notifications": {
    topic: "agents",
    title: "Quiet a noisy project",
    line: "Mute it for a while, or give it its own sound.",
  },
  "claude-code-codex-apple-watch": {
    topic: "devices",
    title: "Answer agents from your Apple Watch",
    line: "Approve and reply right from your wrist.",
  },
  "claude-code-video-answer-chat": {
    topic: "agents",
    title: "Get a video answer in chat",
    line: "Ask in the terminal, then watch the answer.",
  },
  "claude-code-cost-per-answer": {
    topic: "agents",
    title: "See tokens and cost per answer",
    line: "Find both right under each reply.",
  },
  "claude-code-website-login": {
    topic: "agents",
    title: "Let agents sign in to websites",
    line: "Your password never goes in the chat.",
  },
  "lpm-board-every-agent": {
    topic: "agents",
    title: "See every agent on one board",
    line: "Who needs you, who's working and who's done.",
  },
  "lpm-agent-kanban": {
    topic: "agents",
    title: "Take agent work from review to done",
    line: "See what's left to review and to ship.",
  },
  "claude-code-codex-multiple-computers": {
    topic: "devices",
    title: "Share heavy work between your computers",
    line: "Builds run elsewhere, and your Mac stays free.",
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    topic: "agents",
    title: "Fix an lpm bug with your own agent",
    line: "Describe it, and get a fix and a pull request.",
  },
  "lpm-full-tutorial": {
    topic: "get-started",
    title: "The full lpm tutorial",
    line: "Start six jobs at once, each in its own copy.",
  },
  "lpm-run-heavy-work-on": {
    topic: "devices",
    title: "Make agents faster with your computers",
    line: "See the time saved, and choose who helps.",
  },
  "mac-storage-full": {
    topic: "get-started",
    title: "Free up space when your Mac is full",
    line: "Clear Xcode, Docker and node_modules safely.",
  },
  "claude-code-codex-video-reply": {
    topic: "agents",
    title: "Turn any answer into a video",
    line: "Before you ask, or under an answer you have.",
  },
};

export type LessonCardData = {
  lesson: YouTubeLessonId;
  title: string;
  line: string;
};

export type LessonTopic = Topic & { lessons: LessonCardData[] };

const ENTRIES = Object.entries(LESSONS) as [
  YouTubeLessonId,
  (typeof LESSONS)[YouTubeLessonId],
][];

export const LESSON_TOPICS: LessonTopic[] = TOPICS.map((topic) => ({
  ...topic,
  lessons: ENTRIES.filter(([, entry]) => entry.topic === topic.id).map(
    ([lesson, { title, line }]) => ({ lesson, title, line }),
  ),
}));

export type FiledLesson = LessonCardData & { topic: LessonTopic };

const FILED: FiledLesson[] = LESSON_TOPICS.flatMap((topic) =>
  topic.lessons.map((card) => ({ ...card, topic })),
);

// A lesson's card and the topic it is filed under, by its slug.
export const findLesson = (slug: string): FiledLesson | undefined =>
  FILED.find(({ lesson }) => lesson === slug);

// The one after it on the lessons page. A topic's last leads to the next topic.
export const nextLesson = (id: YouTubeLessonId): FiledLesson | undefined =>
  FILED[FILED.findIndex(({ lesson }) => lesson === id) + 1];

export const LESSON_IDS = FILED.map(({ lesson }) => lesson);

export const ALL_LESSONS_MINUTES = Math.round(
  LESSON_IDS.reduce((sum, id) => sum + LESSON_CHAPTERS[id].seconds, 0) / 60,
);
