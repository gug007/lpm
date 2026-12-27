import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  settings: {} as { terminalFontSize?: number },
  save: vi.fn(),
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));
vi.mock("./store/settings", () => ({
  getSettings: () => h.settings,
  saveSettings: h.save,
  useSettingsStore: vi.fn(),
}));
vi.mock("./interfaceZoom", () => ({ useInterfaceZoom: vi.fn() }));
vi.mock("./notifications/toast", () => ({ toast: h.toast }));

import { stepTerminalFontSize } from "./terminalFontSizeStep";

beforeEach(() => {
  h.settings = {};
  h.save.mockImplementation(async (patch: object) => {
    await Promise.resolve();
    h.settings = { ...h.settings, ...patch };
  });
});
afterEach(() => vi.clearAllMocks());

const said = () => h.toast.mock.lastCall as [string, { id: string; description: string; action?: { label: string; onClick: () => void } }];

it("steps once for each quick press, in one message", async () => {
  await Promise.all([1, 1, 1].map(stepTerminalFontSize));
  expect(h.settings.terminalFontSize).toBe(15);
  expect(said()).toEqual([
    "Terminal text size 15",
    { id: "terminal-font-size", description: "All terminals", action: expect.objectContaining({ label: "Reset" }) },
  ]);
  expect(new Set(h.toast.mock.calls.map(([, options]) => options.id)).size).toBe(1);
});

it("goes back to 12 from the key and from Reset", async () => {
  h.settings = { terminalFontSize: 20 };
  await stepTerminalFontSize(0);
  expect(h.settings.terminalFontSize).toBe(12);
  expect(said()[1].action).toBeUndefined();
  await stepTerminalFontSize(-1);
  said()[1].action!.onClick();
  await vi.waitFor(() => expect(h.settings.terminalFontSize).toBe(12));
});

it("says when the size can't go further, and saves nothing", async () => {
  h.settings = { terminalFontSize: 24 };
  await stepTerminalFontSize(1);
  expect(said()[0]).toBe("Terminal text size 24");
  expect(said()[1].description).toBe("All terminals · Largest size");
  h.settings = { terminalFontSize: 8 };
  await stepTerminalFontSize(-1);
  expect(said()[1].description).toBe("All terminals · Smallest size");
  expect(h.save).not.toHaveBeenCalled();
});

it("says a size that couldn't be saved, and steps again after it", async () => {
  h.save.mockRejectedValueOnce(new Error("disk full"));
  await stepTerminalFontSize(1);
  expect(h.toast.error).toHaveBeenCalledWith(expect.stringContaining("disk full"));
  await stepTerminalFontSize(1);
  expect(h.settings.terminalFontSize).toBe(13);
});
