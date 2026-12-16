import { describe, expect, it } from "vitest";
import {
  idleStatus,
  isLastOn,
  NO_WORK,
  sharingLabel,
  sharingSummary,
  unblock,
  unusableStatus,
  type SharedWork,
  type SharingComputer,
  type WorkCommand,
} from "./workSharing";
import { MACHINE } from "./machineWords";

const computer = (id: string, over: Partial<SharingComputer> = {}): SharingComputer => ({
  id,
  name: id,
  on: true,
  state: "ready",
  platform: "macos",
  running: [],
  always: false,
  canUse: false,
  wake: "",
  ...over,
});
const here = (over: Partial<SharingComputer> = {}) => computer("here", { name: MACHINE.ThisMachine, ...over });
const command = (id: number): WorkCommand => ({ id, command: `npm test ${id}`, ranMs: 0 });
const work = (computers: SharingComputer[], over: Partial<SharedWork> = {}): SharedWork => ({
  ...NO_WORK,
  computers,
  ...over,
});

describe("which computers share a project's work", () => {
  it("counts only the ones that are on and can take it", () => {
    const list = [here(), computer("studio"), computer("mini", { on: false }), computer("air", { state: "offline" })];
    expect(sharingLabel(work(list))).toBe("2 computers");
    expect(sharingSummary(work(list))).toBe("Work is shared evenly between 2 computers");
  });

  it("names the only one left, and keeps it on", () => {
    const list = [here({ on: false }), computer("studio"), computer("air", { state: "offline" })];
    expect(sharingLabel(work(list))).toBe("studio only");
    expect(sharingSummary(work([here()]))).toBe(`All work runs on ${MACHINE.thisMachine}`);
    expect(isLastOn(list[1], list)).toBe(true);
    expect(isLastOn(list[0], list)).toBe(false);
  });

  it("says when none that is on can take it", () => {
    const list = [here({ on: false }), computer("studio", { state: "offline" })];
    expect(sharingLabel(work(list))).toBe("No computer on");
    expect(isLastOn(list[0], list)).toBe(false);
  });

  it("counts what runs and what waits", () => {
    const list = [here({ running: [command(1)] }), computer("studio", { running: [command(2)] })];
    const busy = work(list, { waiting: [command(3), command(4)] });
    expect(sharingSummary(busy)).toBe("2 running, 2 waiting");
    expect(sharingLabel(busy)).toBe("2 computers · 2 waiting");
    expect(sharingSummary(work(list))).toBe("2 running");
    expect(sharingSummary(work([here()], { waiting: [command(3)] }))).toBe("1 waiting");
  });

  it("says when this computer goes last to spare its battery", () => {
    const list = [here(), computer("studio")];
    const spared = work(list, { sparing: { on: true, onBattery: true } });
    expect(sharingSummary(spared)).toBe(`${MACHINE.ThisMachine} is on battery, so it goes last`);
    expect(idleStatus(list[0], spared)).toBe("On battery, used last");
    expect(idleStatus(list[1], spared)).toBe("Ready");
    expect(idleStatus(list[0], work(list, { sparing: { on: true, onBattery: false } }))).toBe("Ready");
    expect(idleStatus(list[0], work(list, { sparing: { on: false, onBattery: true } }))).toBe("Ready");
    const alone = [here(), computer("studio", { on: false })];
    expect(idleStatus(alone[0], work(alone, { sparing: { on: true, onBattery: true } }))).toBe("Ready");
  });

  it("says what an idle computer does", () => {
    const idle = (over: Partial<SharingComputer>) => idleStatus(computer("c", over), NO_WORK);
    expect(idle({})).toBe("Ready");
    expect(idle({ always: true })).toBe("Ready, always allowed");
    expect(idle({ always: true, on: false })).toBe("Not used for this project");
  });

  it("says why a computer can't take work, and offers what would change that", () => {
    const button = (over: Partial<SharingComputer>) => unblock(computer("c", { canUse: true, ...over }))?.label;
    const why = (over: Partial<SharingComputer>) => unusableStatus(computer("c", over));
    expect(why({ state: "notAllowed" })).toBe("No commands yet");
    expect(button({ state: "notAllowed" })).toBe("Allow");
    expect(why({ state: "offline" })).toBe("Offline");
    expect(why({ state: "offline", wake: "waking" })).toBe("Waking it…");
    expect(why({ state: "offline", wake: "failed" })).toBe("Didn't wake");
    expect(button({ state: "offline" })).toBe("Wake");
    expect(button({ state: "offline", canUse: false })).toBeUndefined();
    expect(why({ state: "otherSystem", platform: "linux" })).toBe("Linux");
    expect(button({ state: "otherSystem", platform: "linux" })).toBe("Use anyway");
    expect(why({ state: "needsUpdate" })).toBe("Needs a newer lpm");
    expect(button({ state: "needsUpdate" })).toBeUndefined();
  });
});
