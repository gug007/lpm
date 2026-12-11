import { File, Pencil, Search, Terminal, type LucideIcon } from "lucide-react";

export type Tone = "dim" | "ok" | "bad" | "bright";
export type Kind = "head" | "result" | "detail";
export type TermLine = { kind: Kind; segs: [text: string, tone?: Tone][] } | null;

// A step as both views show it: the block Claude Code prints in the terminal,
// and the one row the chat gives it.
type Step = { icon: LucideIcon; text: string; added?: number; removed?: number; term: TermLine[] };
type Turn = { prompt: string; asked: string; steps: Step[]; reply: string; answered: string };
export type ChatTurn = Turn & { added: number; removed: number };

const head = (text: string, tone: Tone = "ok"): TermLine => ({
  kind: "head",
  segs: [["⏺", tone], [` ${text}`]],
});
const result = (...segs: [string, Tone?][]): TermLine => ({ kind: "result", segs: [["⎿  "], ...segs] });
const prompt = (text: string): TermLine => ({ kind: "head", segs: [[">", "dim"], [` ${text}`]] });

const TURNS: Turn[] = [
  {
    prompt: "The checkout test fails about one run in five. Find out why",
    asked: "10:41",
    steps: [
      {
        icon: Terminal,
        text: "Ran npm test · 1 failed",
        term: [
          head("Bash(npm test -- checkout)"),
          result(["FAIL", "bad"], [" src/cart/checkout.test.ts"]),
          { kind: "detail", segs: [["✕ applies the discount (31 ms)"]] },
          { kind: "detail", segs: [["… +52 lines (ctrl+o to expand)", "dim"]] },
        ],
      },
      {
        icon: File,
        text: "Read checkout.test.ts",
        term: [head("Read(src/cart/checkout.test.ts)"), result(["Read 118 lines"])],
      },
      {
        icon: Pencil,
        text: "Edited checkout.test.ts",
        added: 6,
        removed: 2,
        term: [
          head("Update(src/cart/checkout.test.ts)"),
          result(["Updated src/cart/checkout.test.ts with 6 additions and 2 removals"]),
        ],
      },
      {
        icon: Terminal,
        text: "Ran npm test · 14 passed",
        term: [head("Bash(npm test -- checkout)"), result(["PASS src/cart/checkout.test.ts"])],
      },
    ],
    reply: "Two tests shared one cart, so whichever ran first left items behind. Each test now gets a fresh cart.",
    answered: "10:42",
  },
  {
    prompt: "Now check the other cart tests for the same problem",
    asked: "10:43",
    steps: [
      {
        icon: Search,
        text: "Searched for sharedCart · 1 file",
        term: [head('Search(pattern: "sharedCart", path: "src/cart")'), result(["Found 1 file"])],
      },
      {
        icon: Pencil,
        text: "Edited cart.test.ts",
        added: 4,
        removed: 1,
        term: [
          head("Update(src/cart/cart.test.ts)"),
          result(["Updated src/cart/cart.test.ts with 4 additions and 1 removal"]),
        ],
      },
      {
        icon: Terminal,
        text: "Ran npm test · 38 passed",
        term: [head("Bash(npm test)"), result(["Tests: ", "dim"], ["38 passed", "ok"], [", 38 total", "dim"])],
      },
    ],
    reply: "One more file, cart.test.ts, shared a cart the same way. It now makes a fresh one too, and all 38 tests pass.",
    answered: "10:44",
  },
];

export const CHAT_TURNS: ChatTurn[] = TURNS.map((turn) => ({
  ...turn,
  added: turn.steps.reduce((sum, step) => sum + (step.added ?? 0), 0),
  removed: turn.steps.reduce((sum, step) => sum + (step.removed ?? 0), 0),
}));

// What the terminal prints for each turn, one block per thing that happens: the
// prompt, a block per finished step, the reply last.
export const TERMINAL_TURNS: TermLine[][][] = TURNS.map((turn, i) => [
  [...(i > 0 ? [null] : []), prompt(turn.prompt), null],
  ...turn.steps.map((step) => step.term),
  [null, head(turn.reply, "bright")],
]);
