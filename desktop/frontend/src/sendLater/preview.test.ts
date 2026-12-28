import { expect, it } from "vitest";
import { forwardedTo } from "../conversation/agentsTray";
import { fencedBlock } from "../mentionGitCapture";
import { promptPreview } from "./preview";

it("names what a prompt carries instead of spelling it out", () => {
  const diff = fencedBlock("Uncommitted changes (3 files)", "diff --git a/a b/a\n+1", "diff");
  expect(promptPreview(`Review ${diff}then stop`)).toBe("Review Uncommitted changes then stop");
  expect(promptPreview("Review Uncommitted changes (read when sent, without `a.ts`)\nthen stop")).toBe("Review Uncommitted changes then stop");
  expect(promptPreview("Fix [Image #1]\n\n  the header")).toBe("Fix the header");
  expect(promptPreview("[Image #1]")).toBe("Image");
  expect(promptPreview("abcdefgh", 5)).toBe("abcd…");
  expect(promptPreview(forwardedTo("reviewer", "Check the footer"))).toBe("Check the footer");
});
