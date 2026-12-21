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
const LESSONS: Record<YouTubeLessonId, { topic: TopicId; title: string }> = {
  "lpm-in-3-minutes": { topic: "get-started", title: "lpm in 3 minutes" },
  "add-project": { topic: "get-started", title: "Add your first project" },
  "start-project": { topic: "get-started", title: "Start and stop your dev server" },
  "edit-services": { topic: "get-started", title: "Edit and add services" },
  "switch-profiles": { topic: "get-started", title: "Run only the services you need" },
  "archive-projects": { topic: "get-started", title: "Archive projects and free disk space" },
  "project-rows": { topic: "get-started", title: "Show branch, PR and changes on each row" },
  "project-about": { topic: "get-started", title: "Note what each copy is for, with its links" },
  "add-action": { topic: "buttons", title: "Turn any command into a button" },
  "dynamic-action-labels": { topic: "buttons", title: "Buttons that show live info" },
  "six-action-button-ideas": { topic: "buttons", title: "Six ideas for charts on your buttons" },
  "mini-apps": { topic: "buttons", title: "Open your own dashboard in a tab" },
  "action-zones": { topic: "buttons", title: "Stack buttons in rows and layers" },
  "run-any-ai-coding-agent": { topic: "agents", title: "Run any AI coding agent" },
  "parallel-agents": { topic: "agents", title: "Run agents in parallel copies" },
  "run-agent-commands-in-one-click": {
    topic: "agents",
    title: "Run an agent's commands in one click",
  },
  "review-code-changes": { topic: "agents", title: "Review code changes" },
  "auto-pull-complete-guide": { topic: "agents", title: "Pull from Git automatically" },
  "claude-code-codex-video-answers": { topic: "agents", title: "Get an answer as a video" },
  "claude-code-codex-nano-banana-images": { topic: "agents", title: "Make images with Nano Banana" },
  "multiple-accounts": { topic: "accounts", title: "Several Claude Code accounts" },
  "accounts-switching": { topic: "accounts", title: "Switch accounts before a limit" },
  "switch-claude-account-mid-session": {
    topic: "accounts",
    title: "Switch accounts mid-session",
  },
  "two-claude-accounts-chrome": { topic: "accounts", title: "Chrome on a second account" },
  "claude-statusline": { topic: "accounts", title: "Claude Code statusline" },
  "codex-statusline": { topic: "accounts", title: "Codex statusline" },
  "create-an-automation": { topic: "automations", title: "Create an automation" },
  "automations-that-ask-you-first": {
    topic: "automations",
    title: "Automations that ask you first",
  },
  "connect-iphone": { topic: "devices", title: "Run Claude Code from your iPhone" },
  "claude-code-codex-remote-server": {
    topic: "devices",
    title: "Run agents on a remote server",
  },
  "keep-agents-running-on-server": {
    topic: "devices",
    title: "Keep agents running with the laptop shut",
  },
  "share-terminal-in-browser": { topic: "devices", title: "Share a terminal in a browser" },
  "sync-ignored-files": { topic: "devices", title: "Sync .env and other ignored files" },
  "stop-mac-sleeping-while-agents-run": {
    topic: "devices",
    title: "Keep your Mac awake while agents run",
  },
  "agents-other-computer": {
    topic: "devices",
    title: "Hand work to your other computer",
  },
  "manage-claude-code-codex-skills": {
    topic: "agents",
    title: "Manage skills in one place",
  },
  "organize-claude-code-codex-skills-folders": {
    topic: "agents",
    title: "Organize skills in folders",
  },
  "talk-start-agent": { topic: "agents", title: "Start an agent with one sentence" },
  todos: { topic: "agents", title: "Save work for later, then run it" },
  "chat-mode": { topic: "agents", title: "Read an agent's work as a chat" },
  "lpm-read-aloud": { topic: "agents", title: "Hear an agent's answer read aloud" },
  "project-notifications": { topic: "agents", title: "Quiet a noisy project" },
  "claude-code-codex-apple-watch": { topic: "devices", title: "Answer agents from your Apple Watch" },
  "claude-code-video-answer-chat": { topic: "agents", title: "Get a video answer in chat" },
  "claude-code-cost-per-answer": { topic: "agents", title: "See tokens and cost per answer" },
  "claude-code-website-login": { topic: "agents", title: "Let agents sign in to websites" },
  "lpm-board-every-agent": { topic: "agents", title: "See every agent on one board" },
  "lpm-agent-kanban": { topic: "agents", title: "Take agent work from review to done" },
  "claude-code-codex-multiple-computers": {
    topic: "devices",
    title: "Share heavy work between your computers",
  },
  "found-a-bug-in-lpm-let-your-agent-fix-it": {
    topic: "agents",
    title: "Fix an lpm bug with your own agent",
  },
  "lpm-full-tutorial": { topic: "get-started", title: "The full lpm tutorial" },
};

export type LessonCardData = { lesson: YouTubeLessonId; title: string };

export type LessonTopic = Topic & { lessons: LessonCardData[] };

const ENTRIES = Object.entries(LESSONS) as [
  YouTubeLessonId,
  (typeof LESSONS)[YouTubeLessonId],
][];

export const LESSON_TOPICS: LessonTopic[] = TOPICS.map((topic) => ({
  ...topic,
  lessons: ENTRIES.filter(([, entry]) => entry.topic === topic.id).map(
    ([lesson, { title }]) => ({ lesson, title }),
  ),
}));

// A lesson's card and the topic it is filed under, by its slug.
export function findLesson(
  slug: string,
): (LessonCardData & { topic: LessonTopic }) | undefined {
  for (const topic of LESSON_TOPICS) {
    const card = topic.lessons.find(({ lesson }) => lesson === slug);
    if (card) return { ...card, topic };
  }
  return undefined;
}

export const LESSON_IDS = LESSON_TOPICS.flatMap((topic) =>
  topic.lessons.map(({ lesson }) => lesson),
);

export const ALL_LESSONS_MINUTES = Math.round(
  LESSON_IDS.reduce((sum, id) => sum + LESSON_CHAPTERS[id].seconds, 0) / 60,
);
