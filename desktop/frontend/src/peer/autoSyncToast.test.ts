import { describe, it, expect } from "vitest";
import { machineWords } from "../machineWords";
import { autoSyncToast, ERROR_TOAST_GAP_MS, type AutoSyncResult } from "./autoSyncToast";
import type { SyncItem } from "./syncItems";

const STUDIO = { name: "Studio", words: machineWords(true) };
const theirs = (over: Partial<SyncItem> = {}): SyncItem => ({
  kind: "project",
  name: "web",
  direction: "toLocal",
  localMtime: 1,
  remoteMtime: 2,
  conflict: true,
  ...over,
});
const ours = (over: Partial<SyncItem> = {}) => theirs({ direction: "toRemote", localMtime: 2, remoteMtime: 1, ...over });

function result(over: Partial<AutoSyncResult> = {}): AutoSyncResult {
  return { slug: "aa", applied: 0, pushed: 0, errors: [], conflicts: [], backupPath: "", ...over };
}

describe("autoSyncToast", () => {
  it("says nothing for a clean run", () => {
    expect(autoSyncToast(result({ applied: 3, pushed: 1 }), STUDIO, undefined, 0)).toBeNull();
    expect(autoSyncToast(result(), STUDIO, undefined, 0)).toBeNull();
  });

  const conflict = (conflicts: SyncItem[], backupPath = "") => {
    const t = autoSyncToast(result({ conflicts, backupPath }), STUDIO, undefined, 0);
    if (t?.kind !== "conflict") throw new Error("no conflict message");
    return t;
  };

  it("says whose version of one item was kept, and where the other is", () => {
    expect(conflict([theirs()], "/backup")).toEqual({
      kind: "conflict",
      message: "web changed on both Macs",
      description: "Kept Studio's version, which is newer. This Mac's is in the backup.",
      backupPath: "/backup",
    });
    expect(conflict([ours()])).toMatchObject({
      description: "Kept this Mac's version, which is newer. Studio's is in the backup there.",
      backupPath: undefined,
    });
  });

  it("doesn't call a version newer that isn't, nor a removal a version", () => {
    expect(conflict([theirs({ localMtime: 9 })]).description).toMatch(/^Kept Studio's version\. /);
    expect(conflict([theirs({ deleted: true })]).description).toMatch(/^Removed here too, as on Studio\./);
    expect(conflict([ours({ deleted: true })]).description).toMatch(/^Removed on Studio too, as here\./);
  });

  it("counts how many of several were kept from each", () => {
    const some = conflict([theirs(), ours({ name: "api" }), theirs({ kind: "skill", name: "ship" })], "/backup");
    expect(some.message).toBe("3 items changed on both Macs");
    expect(some.description).toMatch(/^Kept 2 from Studio and 1 from this Mac\./);
    expect(some.backupPath).toBe("/backup");
    expect(conflict([theirs(), theirs({ name: "api" })]).description).toMatch(/^Kept all 2 from Studio\./);
    expect(conflict([ours(), ours({ name: "api" })]).description).toMatch(/^Kept all 2 from this Mac\./);
  });

  it("surfaces an error and names the Mac", () => {
    const t = autoSyncToast(result({ errors: ["web: boom"] }), STUDIO, undefined, 0);
    expect(t).toEqual({
      kind: "error",
      message: "Couldn't finish syncing with Studio. It'll keep trying.",
    });
  });

  it("prefers the error over a conflict in the same run", () => {
    const t = autoSyncToast(
      result({ errors: ["x"], conflicts: [theirs()] }),
      STUDIO,
      undefined,
      0,
    );
    expect(t?.kind).toBe("error");
  });

  it("throttles repeat error toasts per peer, then allows one after the gap", () => {
    // An error shown at t=1000 suppresses another within the gap.
    expect(autoSyncToast(result({ errors: ["x"] }), STUDIO, 1000, 1000 + 5_000)).toBeNull();
    // After the gap it surfaces again.
    const later = 1000 + ERROR_TOAST_GAP_MS;
    expect(autoSyncToast(result({ errors: ["x"] }), STUDIO, 1000, later)?.kind).toBe("error");
  });

  it("does not throttle conflicts", () => {
    // A conflict is not gated by the error timestamp.
    const t = autoSyncToast(result({ conflicts: [theirs()] }), STUDIO, 999_999_999, 1000);
    expect(t?.kind).toBe("conflict");
  });
});
