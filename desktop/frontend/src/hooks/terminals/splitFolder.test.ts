import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ folder: vi.fn() }));
vi.mock("../../../bridge/commands", () => ({ TerminalFolder: h.folder }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ projects: [{ name: "shop", root: "/p/shop" }] }) } }));

import { makeFiles, makePaneLeaf, makeTerminal, type TerminalInstance } from "../../paneTree";
import { folderBeside } from "./splitFolder";

const beside = (tab: TerminalInstance, service?: string) =>
  folderBeside("shop", { ...makePaneLeaf("p1", [tab], 0), activeServiceName: service });
const shell = makeTerminal("t1", "Terminal 1");

beforeEach(() => void h.folder.mockReset().mockResolvedValue("/p/shop/apps/web"));
afterEach(() => void vi.useRealTimers());

describe("folderBeside", () => {
  it("is where the terminal in view is now", async () => {
    expect(await beside(shell)).toBe("/p/shop/apps/web");
    expect(h.folder).toHaveBeenCalledWith("t1");
  });

  it("is the main folder beside a service's log, an agent or a page", async () => {
    expect(await beside(shell, "web")).toBeUndefined();
    expect(await beside(makeTerminal("t2", "Claude", { startCmd: "claude" }))).toBeUndefined();
    expect(await beside(makeFiles("f1"))).toBeUndefined();
    expect(h.folder).not.toHaveBeenCalled();
  });

  it("is the main folder when it can't be read, or is that one already", async () => {
    h.folder.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("gone")).mockResolvedValueOnce("/p/shop");
    for (let i = 0; i < 3; i++) expect(await beside(shell)).toBeUndefined();
  });

  it("doesn't hold the split up for a computer that never answers", async () => {
    vi.useFakeTimers();
    h.folder.mockReturnValue(new Promise(() => {}));
    const asked = beside(shell);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await asked).toBeUndefined();
  });
});
