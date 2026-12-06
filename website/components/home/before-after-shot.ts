import type { AgentState } from "./before-after-project-row";

// The After picture is lpm itself: the demo app's sample workspace at 1100 × 930,
// with saas-app, auth-service and ml-pipeline running and auth-service's Claude
// run open in Chat view. Rects are in the capture's CSS px, measured from the
// demo when it was taken; a new capture means measuring them again.
export const SHOT = { src: "/before-after/lpm-after.webp", w: 1100, h: 930 };

export type Rect = { x: number; y: number; w: number; h: number };

export type ShotAgent = {
  project: string;
  /** The agent row's label, as the sidebar shows it. */
  cli: string;
  state: AgentState;
  /** What the row stands for, as the state legend says it. */
  doing: string;
  rect: Rect;
};

// Sidebar order, top to bottom.
export const SHOT_AGENTS: ShotAgent[] = [
  { project: "saas-app", cli: "Codex", state: "working", doing: "has been working for 26s", rect: { x: 8, y: 114, w: 244, h: 26 } },
  { project: "auth-service", cli: "Claude", state: "done", doing: "ran the tests, all green", rect: { x: 8, y: 178, w: 244, h: 26 } },
  { project: "docs-site", cli: "Claude Code", state: "done", doing: "finished in 52s", rect: { x: 8, y: 242, w: 244, h: 26 } },
  { project: "ml-pipeline", cli: "Codex", state: "waiting", doing: "asks whether to refit and score the model", rect: { x: 8, y: 306, w: 244, h: 26 } },
];
