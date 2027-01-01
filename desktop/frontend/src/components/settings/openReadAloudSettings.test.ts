import { beforeEach, expect, it, vi } from "vitest";

const mirror = vi.hoisted(() => ({ IS_MIRROR_WINDOW: false }));
const calls = vi.hoisted(() => ({ focus: vi.fn(async (_project?: string, _view?: string) => {}), view: vi.fn(), tab: vi.fn(), reveal: vi.fn() }));
vi.mock("../../mirror", () => mirror);
vi.mock("../../../bridge/commands", () => ({ FocusMainWindow: calls.focus }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ setView: calls.view, setSettingsTab: calls.tab }) } }));
vi.mock("./revealSettingsRow", () => ({ revealSettingsRow: calls.reveal }));

import { openReadAloudSettings, openReadAloudView } from "./openReadAloudSettings";

beforeEach(() => vi.clearAllMocks());

it("has the main window open the row a detached one asks for", () => {
  mirror.IS_MIRROR_WINDOW = true;
  openReadAloudSettings("tts.model");
  expect(calls.view).not.toHaveBeenCalled();
  const asked = calls.focus.mock.lastCall![1]!;

  mirror.IS_MIRROR_WINDOW = false;
  expect(openReadAloudView(asked)).toBe(true);
  expect(calls.view).toHaveBeenCalledWith("settings");
  expect(calls.tab).toHaveBeenCalledWith("tts");
  expect(calls.reveal).toHaveBeenCalledWith("tts.model");
  expect(openReadAloudView("settings")).toBe(false);
});
