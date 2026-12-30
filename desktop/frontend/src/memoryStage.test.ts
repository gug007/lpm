import { expect, it } from "vitest";
import { goalOf, lastAgentOf, lastSaverOf, stageOf } from "./memoryStage";

const doc = (state: string, timeline: string) =>
  `# Billing\n\n## Goal\nChange a plan.\n\n## Current state\n${state}\n\n## Timeline\n${timeline}\n`;

it("shows what the newest entry says is next", () => {
  const text = doc(
    "Upgrades work.",
    "\n### 2026-12-25 10:00 — codex\n- Next: upgrades\n\n### 2026-12-26 16:40 — claude\n- Done: upgrades\n- **Next:** set `proration_behavior`, then test",
  );
  expect(stageOf(text)).toEqual({ next: true, text: "set proration_behavior, then test" });
  expect(lastAgentOf(text)).toBe("claude");
  expect(lastSaverOf(text)).toBe("Claude");
});

it("falls back to the first sentence of Current state", () => {
  const old = "\n### 2026-12-25 10:00 — codex\n- Next: upgrades\n\n### 2026-12-26 16:40 — claude\n- Done: all of it";
  expect(stageOf(doc("Released in 2.3.0. Nothing is left\nto do.", old))).toEqual({ next: false, text: "Released in 2.3.0." });
  expect(stageOf(doc("- Upgrades work\n- Downgrades don't", ""))).toEqual({ next: false, text: "Upgrades work" });
  expect(stageOf(doc("Waits for\nthe review", ""))).toEqual({ next: false, text: "Waits for the review" });
});

it("says nothing about a session with neither", () => {
  expect(stageOf(doc("", ""))).toBeNull();
  expect(stageOf("# Only a title")).toBeNull();
  expect(goalOf(doc("", ""))).toBe("Change a plan.");
  expect(goalOf("# X\n\n## Goal\n\n## Current state\nIdle")).toBe("");
  expect(lastSaverOf("# X")).toBe("An agent");
});
