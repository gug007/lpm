import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A plain function, not vi.fn(): vitest's own handlers on a mock's promise
// would hide a rejection nobody else handles.
const { opener, toast, setClipboard } = vi.hoisted(() => ({
  opener: { opened: [] as string[], answer: (): Promise<void> => Promise.resolve() },
  toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn() },
  setClipboard: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-opener", () => ({
  openUrl: (url: string) => {
    opener.opened.push(url);
    return opener.answer();
  },
}));
vi.mock("./notifications/toast", () => ({ toast }));
vi.mock("../bridge/commands", () => ({ SetClipboardText: setClipboard }));

import { BrowserOpenURL } from "../bridge/runtime";

const LINK = "https://claude.ai/oauth/authorize?z-07uaTVTka2jJCP8sUV1IAx-smwWBEd4nYJSK98nDYL8";
const settle = () => new Promise((done) => setTimeout(done, 0));
const unhandled = vi.fn();

describe("BrowserOpenURL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    opener.opened = [];
    setClipboard.mockResolvedValue(undefined);
    process.on("unhandledRejection", unhandled);
  });

  afterEach(() => {
    process.off("unhandledRejection", unhandled);
  });

  it("opens the link and says nothing when the browser takes it", async () => {
    opener.answer = () => Promise.resolve();
    BrowserOpenURL(LINK);
    await settle();
    expect(opener.opened).toEqual([LINK]);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("offers the link to copy, and leaves no rejection, when the browser doesn't take it", async () => {
    opener.answer = () =>
      Promise.reject(`Launcher "/usr/bin/open" "--" "${LINK}" failed with ExitStatus(unix_wait_status(256))`);
    BrowserOpenURL(LINK);
    await settle();
    await settle();

    expect(unhandled).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledTimes(1);
    const [title, options] = toast.warning.mock.calls[0];
    expect(`${title} ${options.description}`).not.toContain(LINK);
    expect(options.action.label).toBe("Copy link");

    options.action.onClick();
    await settle();
    expect(setClipboard).toHaveBeenCalledWith(LINK);
    expect(toast.success).toHaveBeenCalledWith("Link copied");
  });
});
