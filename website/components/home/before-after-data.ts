import { gap, line, s, type Line } from "@/components/terminal-line";
import { CLAUDE_SESSION } from "./before-after-session";

// The pile is deliberately colourless: greys, the two agent CLIs' own brand
// marks, and nothing else. State colour — green for running, amber for an agent
// that needs you — only exists in the lpm picture beside it, which is the
// whole argument the section makes. Do not add emerald here.
const TEXT = "text-[#d4d4d4]";
const LIGHT = "text-[#9a9a9a]";
const DIM = "text-[#8d8d8d]";
const FAINT = "text-[#858585]";
const BOLD = "font-semibold text-[#d4d4d4]";
const CLAUDE_ORANGE = "text-[#d97757]";
const PROMPT_CHAR = "text-[#707070]";
// Reuses the pd-blink keyframe, which the reduced-motion block already kills.
const CARET = "text-[#9a9a9a] [animation:pd-blink_1.05s_steps(1)_infinite]";

export type PileWindow = {
  key: string;
  kind: "service" | "agent";
  label: string;
  /** Services wear their port; agents wear their CLI's mark instead. */
  badge?: string;
  mark?: { t: string; c: string };
  lines: Line[];
  /** Its spot on the pile's stage and its drawn size, in stage em; `r` in degrees. */
  x: number;
  y: number;
  r: number;
  w: number;
  h: number;
  /** Its spot on the tall stage. */
  tall: { x: number; y: number };
};

// The pile's stage, in em: the panel sets 1em to 1/39 of its width. ml-pipeline's
// waiting Codex sits buried under its own notebook, which is the point of it.
export const PILE_STAGE = { w: 39, h: 36 };

// Beside the lpm window the same ten stack in a narrow column instead, so the
// one window worth reading gets the width.
export const PILE_STAGE_TALL = { w: 31, h: 56 };

// Ordered back to front: DOM order is paint order.
export const WINDOWS: PileWindow[] = [
  {
    key: "web",
    kind: "service",
    label: "web",
    badge: ":3000",
    lines: [
      line(s("▲ Next.js 16.3.0", DIM)),
      line(s("- Local:  ", LIGHT), s("http://localhost:3000", TEXT)),
      line(s("✓ Ready in 842ms", LIGHT)),
    ],
    x: -1.2,
    y: 1,
    r: -3,
    w: 16.6,
    h: 8.6,
    tall: { x: -0.6, y: -1.6 },
  },
  {
    key: "claude-auth",
    kind: "agent",
    label: "claude · auth-service",
    mark: { t: "✻", c: CLAUDE_ORANGE },
    lines: CLAUDE_SESSION,
    x: 17.8,
    y: 22.4,
    r: 0,
    w: 20.8,
    h: 13,
    tall: { x: 10.4, y: 34.6 },
  },
  {
    // The point of the whole left half: an agent finished, asked a question,
    // and its own notebook lies across the answer it is waiting for.
    key: "codex-ml",
    kind: "agent",
    label: "codex · ml-pipeline",
    mark: { t: ">_", c: "text-[#919191]" },
    lines: [
      line(s("  pipeline/train.py — both files are", TEXT)),
      line(s("  uncommitted in the working tree.", TEXT)),
      gap(s("• ", TEXT), s("Closing the leak will move your eval", TEXT)),
      line(s("  numbers. Refit and score it so you", TEXT)),
      line(s("  see the honest ones before this is", TEXT)),
      line(s("  committed?", TEXT)),
      gap(s("› ", "font-semibold text-[#6b6b6b]"), s("▌", CARET)),
    ],
    x: 0,
    y: 19.4,
    r: -1.5,
    w: 17.4,
    h: 12.4,
    tall: { x: -0.4, y: 25.2 },
  },
  {
    key: "server",
    kind: "service",
    label: "server",
    badge: ":8080",
    lines: [
      line(s("migrations: up to date (14)", DIM)),
      line(s("server listening on :8080", LIGHT)),
      line(s('GET /healthz 200 0.4ms "kube-probe/1.29"', DIM)),
    ],
    x: 14.6,
    y: 0.4,
    r: 1.5,
    w: 14.6,
    h: 8.4,
    tall: { x: 12.8, y: -0.6 },
  },
  {
    key: "postgres",
    kind: "service",
    label: "postgres",
    badge: ":5432",
    lines: [
      line(s("PostgreSQL 16.1 starting up...", DIM)),
      line(s("database system is ready to accept connections", LIGHT)),
    ],
    x: 19.2,
    y: 2.2,
    r: -1,
    w: 13.6,
    h: 7.2,
    tall: { x: 17.2, y: 3.4 },
  },
  {
    key: "api",
    kind: "service",
    label: "api",
    badge: ":3001",
    lines: [
      line(s("=> Booting Puma", DIM)),
      line(s("* Listening on ", LIGHT), s("http://0.0.0.0:3001", TEXT)),
      line(s("Completed 200 OK in 3ms", DIM)),
    ],
    x: 19.2,
    y: 31.6,
    r: 3,
    w: 18,
    h: 8.6,
    tall: { x: 2.6, y: 47.2 },
  },
  {
    key: "redis",
    kind: "service",
    label: "redis",
    badge: ":6379",
    lines: [
      line(s("$ redis-server", DIM)),
      line(s("* oO0OoO0OoO0Oo Redis is starting", DIM)),
      line(s("* Ready to accept connections tcp", LIGHT)),
    ],
    x: 24.4,
    y: 3.8,
    r: -2.5,
    w: 14.4,
    h: 8.2,
    tall: { x: 16.4, y: 7.4 },
  },
  {
    key: "notebook",
    kind: "service",
    label: "notebook",
    badge: ":8888",
    lines: [
      line(s("[I ServerApp] jupyterlab | 4.0.11", DIM)),
      line(s("Jupyter Server 2.12.1 is running at:", LIGHT)),
      line(s("http://localhost:8888/lab?token=9e2e…", TEXT)),
    ],
    x: 1.2,
    y: 29,
    r: 2.5,
    w: 15.6,
    h: 8,
    tall: { x: 0.6, y: 34.8 },
  },
  {
    key: "claude-docs",
    kind: "agent",
    label: "claude · docs-site",
    mark: { t: "✻", c: CLAUDE_ORANGE },
    lines: [
      line(s("⏺ ", TEXT), s("The dev server hot-reloaded; the", TEXT)),
      line(s("  updated pages are live under", TEXT)),
      line(s("  /docs/api.", TEXT)),
      gap(s("✻ Churned for 52s", DIM)),
      gap(s("❯ ", PROMPT_CHAR), s("▌", CARET)),
    ],
    x: 18.4,
    y: 11,
    r: -2,
    w: 19.6,
    h: 10.6,
    tall: { x: 11.8, y: 13.8 },
  },
  {
    key: "codex",
    kind: "agent",
    label: "codex · saas-app",
    mark: { t: ">_", c: "text-[#919191]" },
    lines: [
      {
        spans: [
          s("› ", "font-semibold text-[#6b6b6b]"),
          s("Move the plans table to integer cents", TEXT),
        ],
        band: "bg-white/[0.07]",
      },
      gap(s("• ", DIM), s("Ran", BOLD), s(" bin/rails db:migrate:status", TEXT)),
      line(s("  └ 1 migration pending", DIM)),
      gap(
        s("• ", TEXT),
        s("Working ", LIGHT),
        s("(26s • esc to interrupt)", FAINT),
      ),
    ],
    x: -0.6,
    y: 8.8,
    r: 2,
    w: 17.6,
    h: 10.4,
    tall: { x: -0.8, y: 9 },
  },
];

export const SERVICE_COUNT = WINDOWS.filter((w) => w.kind === "service").length;
export const AGENT_COUNT = WINDOWS.filter((w) => w.kind === "agent").length;
