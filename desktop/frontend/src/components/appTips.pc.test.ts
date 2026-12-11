import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Tips = typeof import("./appTips");
type Words = typeof import("../machineWords");

const g = globalThis as { window?: { __LPM_PLATFORM__?: string } };
let tips: Tips;
let words: Words;

beforeAll(async () => {
  g.window = { __LPM_PLATFORM__: "windows" };
  vi.resetModules();
  tips = await import("./appTips");
  words = await import("../machineWords");
});

afterAll(() => {
  delete g.window;
});

describe("app copy on Windows", () => {
  const kbds = (id: string) =>
    tips.APP_TIPS.find((t) => t.id === id)!.segments.flatMap((s) => (typeof s === "string" ? [] : [s.kbd]));

  it("spells shortcuts out in their Ctrl forms", () => {
    expect(kbds("newline")).toEqual(["Shift+Enter"]);
    expect(kbds("new-terminal")).toEqual(["Ctrl+Shift+T"]);
    expect(kbds("cycle-tabs")).toEqual(["Ctrl+PageUp", "Ctrl+PageDown"]);
    expect(kbds("review-diff")).toEqual(["Ctrl+Alt+Shift+R"]);
  });

  it("names the machine and its file manager for the platform", () => {
    expect(words.MACHINE.thisMachine).toBe("this computer");
    expect(words.revealLabel()).toBe("Show in File Explorer");
  });
});
