export type ChatAgent = "claude" | "codex";

export type Inline = string | { code: string } | { strong: string };
export type Block = { p: Inline[] } | { ul: Inline[][] };

type DiffLine = { n: number; sign: " " | "+" | "-"; text: string };

export type Step = {
  verb: "Read" | "Created" | "Edited" | "Ran";
  subject: string;
  note?: string;
  added?: number;
  removed?: number;
  diff?: DiffLine[];
};

export type ChangedFile = { path: string; added: number; removed: number };

export type Turn = {
  prompt: string;
  worked: string;
  at: string;
  steps: Step[];
  reply: Block[];
  files: ChangedFile[];
};

export type ChatSession = {
  name: string;
  model: string;
  effort: string;
  turns: Turn[];
};

const AUTH_DIFF: DiffLine[] = [
  { n: 12, sign: " ", text: 'import { Router } from "express";' },
  { n: 13, sign: "+", text: 'import { rateLimit } from "../middleware/rateLimit";' },
  { n: 41, sign: "-", text: 'router.post("/login", async (req, res) => {' },
  { n: 41, sign: "+", text: 'router.post("/login", loginLimit, async (req, res) => {' },
];

const FIRST_PROMPT = "add rate limiting to the login route, then run the tests";

const firstTurn = (worked: string): Turn => ({
  prompt: FIRST_PROMPT,
  worked,
  at: "4:12 PM",
  steps: [
    { verb: "Read", subject: "auth.ts" },
    { verb: "Created", subject: "rateLimit.ts", added: 24 },
    { verb: "Edited", subject: "auth.ts", added: 9, removed: 1, diff: AUTH_DIFF },
    { verb: "Ran", subject: "npm test -- auth", note: "14 passed" },
  ],
  reply: [
    {
      p: [
        "Login is now capped at ",
        { strong: "5 tries a minute" },
        " per IP. All 14 auth tests pass.",
      ],
    },
  ],
  files: [
    { path: "src/middleware/rateLimit.ts", added: 24, removed: 0 },
    { path: "src/routes/auth.ts", added: 9, removed: 1 },
  ],
});

export const CHAT_SESSIONS: Record<ChatAgent, ChatSession> = {
  claude: {
    name: "Claude Code",
    model: "Opus 5.5",
    effort: "High",
    turns: [
      firstTurn("1m 48s"),
      {
        prompt: "make the limit configurable",
        worked: "52s",
        at: "4:15 PM",
        steps: [
          { verb: "Read", subject: "config.ts" },
          { verb: "Edited", subject: "config.ts", added: 6, removed: 1 },
          { verb: "Edited", subject: "rateLimit.ts", added: 3, removed: 2 },
          { verb: "Ran", subject: "npm test", note: "16 passed" },
        ],
        reply: [
          { p: ["The limit now comes from config, with the old values as defaults:"] },
          {
            ul: [
              [{ code: "LOGIN_RATE_LIMIT" }, " tries per window, default ", { strong: "5" }],
              [{ code: "LOGIN_RATE_WINDOW_MS" }, " window length, default ", { strong: "60000" }],
            ],
          },
          { p: ["All 16 auth tests pass, including two new ones for the config."] },
        ],
        files: [
          { path: "src/config.ts", added: 6, removed: 1 },
          { path: "src/middleware/rateLimit.ts", added: 3, removed: 2 },
        ],
      },
    ],
  },
  codex: {
    name: "Codex",
    model: "GPT-6 Astra",
    effort: "High",
    turns: [
      firstTurn("1m 52s"),
      {
        prompt: "use express-rate-limit instead of our own middleware",
        worked: "41s",
        at: "4:15 PM",
        steps: [
          { verb: "Read", subject: "rateLimit.ts" },
          { verb: "Ran", subject: "npm install express-rate-limit", note: "added 1 package" },
          { verb: "Edited", subject: "rateLimit.ts", added: 6, removed: 18 },
          { verb: "Ran", subject: "npm test -- auth", note: "14 passed" },
        ],
        reply: [
          { p: ["Switched to express-rate-limit and removed our own middleware:"] },
          {
            ul: [
              [{ code: "express-rate-limit" }, " handles the login route now, still ", { strong: "5 tries a minute per IP" }],
              [{ code: "rateLimit.ts" }, " is down to the config, ", { strong: "18 lines lighter" }],
            ],
          },
          { p: ["All 14 auth tests pass."] },
        ],
        files: [
          { path: "src/middleware/rateLimit.ts", added: 6, removed: 18 },
          { path: "package.json", added: 1, removed: 0 },
        ],
      },
    ],
  },
};

const inlineText = (parts: Inline[]) =>
  parts.map((part) => (typeof part === "string" ? part : "code" in part ? part.code : part.strong)).join("");

// What Copy takes: the reply as it reads on screen, one list item per line.
export const AGENTS = Object.keys(CHAT_SESSIONS) as ChatAgent[];

export function replyText(reply: Block[]): string {
  return reply
    .map((block) => ("p" in block ? inlineText(block.p) : block.ul.map((item) => `- ${inlineText(item)}`).join("\n")))
    .join("\n\n");
}

// The fold row's tally, "read 1 · edited 2 · ran 1", counting a new file as an edit.
export function workParts(steps: Step[]): string {
  const count = (verbs: Step["verb"][]) => steps.filter((step) => verbs.includes(step.verb)).length;
  return [
    ["read", count(["Read"])],
    ["edited", count(["Created", "Edited"])],
    ["ran", count(["Ran"])],
  ]
    .filter(([, n]) => n)
    .map(([label, n]) => `${label} ${n}`)
    .join(" · ");
}

export function filesTotal(files: ChangedFile[]): { added: number; removed: number } {
  return files.reduce(
    (sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }),
    { added: 0, removed: 0 },
  );
}
