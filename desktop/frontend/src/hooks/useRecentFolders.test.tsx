// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ folders: vi.fn(), clis: vi.fn() }));

vi.mock("../../bridge/commands", () => ({ RecentFolders: mocks.folders }));
vi.mock("./useAIPicker", () => ({ checkAICLIs: mocks.clis, aiAvailability: (a: unknown) => a }));

import { useRecentFolders, type RecentFoldersState } from "./useRecentFolders";

const SHOP = { path: "/code/shop", name: "shop", stack: null, uses: [{ app: "claude", label: "Claude Code", usedAt: null }], protectedPlace: null };
const CLIS = { claude: true, codex: false, gemini: false, opencode: false };

let state: RecentFoldersState;
let root: Root;

function Probe() {
  state = useRecentFolders();
  return null;
}

const render = () => act(async () => root.render(<Probe />));

beforeEach(() => {
  mocks.folders.mockReset();
  mocks.clis.mockReset();
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("useRecentFolders", () => {
  it("holds the folders until the installed agents are known", async () => {
    let answer = (_: typeof CLIS) => {};
    mocks.folders.mockResolvedValue([SHOP]);
    mocks.clis.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render();
    expect(state.status).not.toBe("ready");
    await act(async () => answer(CLIS));
    expect(state.status).toBe("ready");
    expect(state.folders[0]).toMatchObject({ ...SHOP, agent: { value: "claude" } });
  });

  it("still lists the folders when the agents can't be checked", async () => {
    mocks.folders.mockResolvedValue([SHOP]);
    mocks.clis.mockRejectedValue("no shell");
    await render();
    expect(state).toEqual({ status: "ready", folders: [{ ...SHOP, agent: null }] });
  });

  it("lists nothing when the folders can't be read", async () => {
    mocks.folders.mockRejectedValue("nope");
    mocks.clis.mockResolvedValue(CLIS);
    await render();
    expect(state).toEqual({ status: "ready", folders: [] });
  });
});
