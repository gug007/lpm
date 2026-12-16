import { describe, expect, it } from "vitest";
import { isLastOn, sharingFix, sharingLabel, sharingStatus, sharingSummary, type SharingComputer } from "./workSharing";
import { MACHINE } from "./machineWords";

const computer = (id: string, over: Partial<SharingComputer> = {}): SharingComputer => ({
  id,
  name: id,
  on: true,
  state: "ready",
  platform: "macos",
  running: [],
  ...over,
});
const here = (over: Partial<SharingComputer> = {}) => computer("here", { name: MACHINE.ThisMachine, ...over });

describe("which computers share a project's work", () => {
  it("counts only the ones that are on and can take it", () => {
    const list = [here(), computer("studio"), computer("mini", { on: false }), computer("air", { state: "offline" })];
    expect(sharingLabel(list)).toBe("2 computers");
    expect(sharingSummary(list)).toBe("Work is shared evenly between 2 computers");
  });

  it("names the only one left, and keeps it on", () => {
    const list = [here({ on: false }), computer("studio"), computer("air", { state: "offline" })];
    expect(sharingLabel(list)).toBe("studio only");
    expect(sharingSummary([here()])).toBe(`All work runs on ${MACHINE.thisMachine}`);
    expect(isLastOn(list[1], list)).toBe(true);
    expect(isLastOn(list[0], list)).toBe(false);
  });

  it("says when none that is on can take it", () => {
    const list = [here({ on: false }), computer("studio", { state: "offline" })];
    expect(sharingLabel(list)).toBe("No computer on");
    expect(isLastOn(list[0], list)).toBe(false);
  });

  it("says what each computer does, or why it can't", () => {
    const list = [here()];
    const status = (over: Partial<SharingComputer>) => sharingStatus(computer("c", over), list);
    expect(status({})).toBe("Ready");
    expect(status({ on: false })).toBe("Not used for this project");
    expect(status({ running: ["npm test"], on: false })).toBe("Running npm test");
    expect(status({ running: ["a", "b"] })).toBe("Running 2 commands");
    expect(status({ state: "offline" })).toBe("Offline");
    expect(status({ state: "notAllowed" })).toBe("Doesn't allow commands");
    expect(sharingFix(computer("Studio", { state: "notAllowed" }))).toContain("Settings → Connections → Studio");
    expect(sharingFix(computer("Studio"))).toBeUndefined();
    expect(status({ state: "otherSystem", platform: "linux" })).toBe("Runs Linux, not macOS");
  });
});
