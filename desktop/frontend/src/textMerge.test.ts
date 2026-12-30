import { expect, it } from "vitest";
import { hasConflictMarks, mergeTexts } from "./textMerge";

const WHO = { mine: "You", theirs: "Claude" };
const base = "## Current state\nUpgrades work.\n\n## Timeline\n\n### 26 — codex\n- Done: upgrades\n";
const merge = (mine: string, theirs: string) => mergeTexts(base, mine, theirs, WHO);

it("keeps a line added to the last entry above the entry an agent added", () => {
  const { text, marked } = merge(`${base}- Decided: keep the price`, `${base}\n### 27 — claude\n- Learned: no proration\n`);
  expect(text).toBe(`${base}- Decided: keep the price\n\n### 27 — claude\n- Learned: no proration\n`);
  expect(marked).toBe(false);
});

it("puts an entry of your own after the agent's", () => {
  const { text } = merge(`${base}\n### 27 — me\n- Decided: keep the price\n`, `${base}\n### 27 — claude\n- Learned: no proration\n`);
  expect(text.indexOf("— claude")).toBeLessThan(text.indexOf("— me"));
});

it("takes changes to different lines from both", () => {
  const { text, marked } = merge(
    base.replace("- Done: upgrades", "- Done: upgrades and trials"),
    base.replace("Upgrades work.", "Downgrades work too."),
  );
  expect(text).toBe(base.replace("Upgrades work.", "Downgrades work too.").replace("- Done: upgrades", "- Done: upgrades and trials"));
  expect(marked).toBe(false);
});

it("marks the lines both changed, and takes the same change once", () => {
  const { text, marked } = merge(base.replace("Upgrades work.", "Mine."), base.replace("Upgrades work.", "Theirs."));
  expect(marked).toBe(true);
  expect(text).toContain("<<<<<<< Claude\nTheirs.\n=======\nMine.\n>>>>>>> You\n");
  expect(hasConflictMarks(text)).toBe(true);
  const same = base.replace("Upgrades work.", "Same.");
  expect(merge(same, same)).toEqual({ text: same, marked: false });
});

it("loses neither side of a deletion", () => {
  const { text } = merge(base.replace("- Done: upgrades\n", ""), `${base}- Next: downgrades\n`);
  expect(text).not.toContain("- Done: upgrades");
  expect(text).toContain("- Next: downgrades");
});
