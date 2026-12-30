import { beforeEach, describe, expect, it, vi } from "vitest";

const system = vi.hoisted(() => ({ isMac: true }));
vi.mock("./platform", async (original) => ({
  ...(await original<typeof import("./platform")>()),
  get isMac() {
    return system.isMac;
  },
}));

import { onCommitKey } from "./commitKeys";

function commits(mods: Partial<Record<"metaKey" | "ctrlKey" | "shiftKey", boolean>>) {
  const pushes: boolean[] = [];
  const press = { key: "Enter", metaKey: false, ctrlKey: false, shiftKey: false, preventDefault: () => {}, ...mods };
  onCommitKey(press, (andPush) => pushes.push(andPush));
  return pushes;
}

beforeEach(() => {
  system.isMac = true;
});

describe("onCommitKey", () => {
  it("commits on ⌘↵ alone on a Mac, where ⌃↵ sends to Claude", () => {
    expect(commits({ metaKey: true })).toEqual([false]);
    expect(commits({ metaKey: true, shiftKey: true })).toEqual([true]);
    expect(commits({ ctrlKey: true })).toEqual([]);
  });

  it("commits on Ctrl+Enter elsewhere", () => {
    system.isMac = false;
    expect(commits({ ctrlKey: true })).toEqual([false]);
    expect(commits({ ctrlKey: true, shiftKey: true })).toEqual([true]);
    expect(commits({})).toEqual([]);
  });
});
