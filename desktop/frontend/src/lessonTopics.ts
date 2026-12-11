export type LessonTopicId = "get-started" | "buttons" | "agents" | "accounts" | "automations" | "devices";

export interface LessonTopic {
  id: LessonTopicId;
  title: string;
  // The topic's name on the Lessons page's filter, where every word counts.
  short: string;
  description: string;
}

// The topics lpm.cx/lessons groups the videos under, in the same order.
export const LESSON_TOPICS: readonly LessonTopic[] = [
  {
    id: "get-started",
    title: "Get started",
    short: "Get started",
    description: "Add a project, start its dev servers, and choose which ones run.",
  },
  {
    id: "buttons",
    title: "Buttons and actions",
    short: "Buttons",
    description: "Turn the commands you keep typing into buttons in the project header.",
  },
  {
    id: "agents",
    title: "AI coding agents and Git",
    short: "Agents and Git",
    description: "Run Claude Code, Codex and other agents side by side, then review and commit.",
  },
  {
    id: "accounts",
    title: "Claude accounts and limits",
    short: "Accounts and limits",
    description: "Several Claude accounts on one computer, and statuslines that show what's left.",
  },
  {
    id: "automations",
    title: "Automations",
    short: "Automations",
    description: "Prompts and commands that run on a schedule, and ask you when they need to.",
  },
  {
    id: "devices",
    title: "Servers, phones and other computers",
    short: "Servers and phones",
    description: "Keep agents running on a server, drive them from your phone, and share a terminal.",
  },
];
