import { gap, line, s, type Line } from "@/components/terminal-line";
import { CLAUDE_SESSION, PHONE_FROM } from "./before-after-session";
import { SHOT } from "./before-after-shot";

// The pile is deliberately colourless: greys, the two agent CLIs' own brand
// marks, and nothing else. State colour — green for running, amber for an agent
// that needs you — only exists on the other side of the divider, which is the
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

export type Layout = "desk" | "phone";

/** A spot on a stage, in stage em. `w`/`h` override the window's drawn size. */
export type Place = { x: number; y: number; r: number; w?: number; h?: number; lines?: Line[] };

export type PileWindow = {
  key: string;
  kind: "service" | "agent";
  label: string;
  /** Services wear their port; agents wear their CLI's mark instead. */
  badge?: string;
  mark?: { t: string; c: string };
  lines: Line[];
  /** Drawn size, in em. */
  w: number;
  h: number;
} & Record<Layout, Place>;

// Both pictures share one stage per layout, so the divider trades a window for
// the place it takes in lpm: the auth-service services lie over their tabs, the
// Claude window over the pane, and ml-pipeline's waiting Codex sits buried under
// its own notebook. The offsets were fitted to the capture's layout; a new
// capture, or a new spot for it, means refitting them.
const tall = (w: number) => (w * SHOT.h) / SHOT.w;

export const STAGES: Record<Layout, { w: number; h: number; lpm: { x: number; y: number; w: number; h: number } }> = {
  desk: { w: 100, h: 47.5, lpm: { x: 49, y: 4.5, w: 45, h: tall(45) } },
  phone: { w: 39, h: 36, lpm: { x: 1, y: 2.35, w: 37, h: tall(37) } },
};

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
    w: 19.6,
    h: 8.6,
    desk: { x: 6.5, y: 6.5, r: -3 },
    phone: { x: -1.2, y: 1, r: -3, w: 16.6 },
  },
  {
    key: "claude-auth",
    kind: "agent",
    label: "claude · auth-service",
    mark: { t: "✻", c: CLAUDE_ORANGE },
    lines: CLAUDE_SESSION,
    w: 31.5,
    h: 24.4,
    desk: { x: 61.5, y: 15.4, r: 0 },
    phone: { x: 17.8, y: 22.4, r: 0, w: 20.8, h: 13, lines: CLAUDE_SESSION.slice(PHONE_FROM) },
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
    w: 23.4,
    h: 15.5,
    desk: { x: 30, y: 22.4, r: -1.5 },
    phone: { x: 0, y: 19.4, r: -1.5, w: 17.4, h: 12.4 },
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
    w: 18.8,
    h: 8.4,
    desk: { x: 57.6, y: 3.6, r: 1.5 },
    phone: { x: 14.6, y: 0.4, r: 1.5, w: 14.6 },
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
    w: 17.6,
    h: 7.2,
    desk: { x: 63.6, y: 5.4, r: -1 },
    phone: { x: 19.2, y: 2.2, r: -1, w: 13.6 },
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
    w: 21,
    h: 8.6,
    desk: { x: 56.2, y: 37.42, r: 3 },
    phone: { x: 19.2, y: 31.6, r: 3, w: 18 },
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
    w: 16,
    h: 8.2,
    desk: { x: 69.8, y: 7.2, r: -2.5 },
    phone: { x: 24.4, y: 3.8, r: -2.5, w: 14.4 },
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
    w: 20.4,
    h: 8.6,
    desk: { x: 31.5, y: 32.4, r: 2.5 },
    phone: { x: 1.2, y: 29, r: 2.5, w: 15.6, h: 8 },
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
    w: 23.4,
    h: 13.4,
    desk: { x: 6.5, y: 21.8, r: -2 },
    phone: { x: 18.4, y: 11, r: -2, w: 19.6, h: 10.6 },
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
    w: 23.2,
    h: 12.8,
    desk: { x: 21.5, y: 8.4, r: 2 },
    phone: { x: -0.6, y: 8.8, r: 2, w: 17.6, h: 10.4 },
  },
];

export const SERVICE_COUNT = WINDOWS.filter((w) => w.kind === "service").length;
export const AGENT_COUNT = WINDOWS.filter((w) => w.kind === "agent").length;
