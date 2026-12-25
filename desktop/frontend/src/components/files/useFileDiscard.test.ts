import { describe, expect, it } from "vitest";
import { deletesFile } from "./discardTarget";
import type { Changes } from "./useChangedFiles";
import { targetOf } from "./useFileDiscard";

const changes: Changes = {
  status: "ready",
  files: [
    { path: "src/lib/billing.ts", status: "modified" },
    { path: "src/lib/stripe-webhook.ts", status: "untracked" },
    { path: "src/lib/staged.ts", status: "added" },
    { path: "src/lib/moved.ts", status: "renamed" },
    { path: "src/library.ts", status: "untracked" },
  ],
};
const file = (path: string) => targetOf({ path, isDir: false }, changes)!;

describe("targetOf", () => {
  it("deletes a file the last commit doesn't have, staged or not", () => {
    expect(deletesFile(file("src/lib/stripe-webhook.ts"))).toBe(true);
    expect(deletesFile(file("src/lib/staged.ts"))).toBe(true);
    expect(deletesFile(file("src/lib/billing.ts"))).toBe(false);
    expect(deletesFile(file("src/lib/moved.ts"))).toBe(false);
  });

  it("counts a folder's new files", () => {
    const folder = targetOf({ path: "src/lib", isDir: true }, changes)!;
    expect(folder.paths).toHaveLength(4);
    expect(folder.added).toBe(2);
    expect(deletesFile(folder)).toBe(false);
    expect(targetOf({ path: "docs", isDir: true }, changes)).toBeNull();
  });
});
