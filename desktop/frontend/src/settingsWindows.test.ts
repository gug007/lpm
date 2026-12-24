import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  disk: {} as Record<string, unknown>,
  listeners: [] as ((payload: unknown) => void)[],
  sent: [] as { from: string; keys: string[] }[],
  themes: [] as string[],
}));

vi.mock("../bridge/commands", () => ({
  LoadSettings: async () => ({ ...h.disk }),
  SaveSettings: async (settings: Record<string, unknown>) => {
    h.disk = { ...settings };
  },
}));
vi.mock("../bridge/runtime", () => ({
  EventsOn: (_name: string, cb: (payload: unknown) => void) => {
    h.listeners.push(cb);
    return () => {};
  },
  EventsEmit: (_name: string, payload: { from: string; keys: string[] }) => {
    h.sent.push(payload);
    h.listeners.forEach((cb) => cb(payload));
  },
}));
vi.mock("./interfaceSize", () => ({ applyInterfaceSize: vi.fn() }));
vi.mock("./theme", () => ({ applyTheme: (theme: string) => h.themes.push(theme) }));

import { shareSettingsWithOtherWindows } from "./settingsWindows";
import { getSettings, loadSettings, saveSettings } from "./store/settings";

let stop = () => {};

beforeEach(async () => {
  stop();
  Object.assign(h, { disk: { theme: "dark" }, listeners: [], sent: [], themes: [] });
  await loadSettings();
  stop = shareSettingsWithOtherWindows();
});

describe("settings across lpm's windows", () => {
  it("takes on what another window saved", async () => {
    h.disk = { theme: "light", terminalFontSize: 15 };
    h.listeners.forEach((cb) => cb({ from: "another window", keys: ["theme", "terminalFontSize"] }));
    await vi.waitFor(() => expect(getSettings().theme).toBe("light"));
    expect(getSettings().terminalFontSize).toBe(15);
    expect(h.themes).toEqual(["light"]);
  });

  it("says what it changed, and leaves its own word alone", async () => {
    await saveSettings({ theme: "light", terminalFontSize: undefined });
    expect(h.sent.map((saved) => saved.keys)).toEqual([["theme"]]);
    await Promise.resolve();
    expect(h.themes).toEqual([]);
  });

  it("keeps what belongs to one window to itself", async () => {
    await saveSettings({ lastSelectedProject: "shop", sidebarWidth: 300, composerOpen: false });
    expect(h.sent).toEqual([]);
  });
});
