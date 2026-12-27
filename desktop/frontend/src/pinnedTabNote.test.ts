import { beforeEach, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { custom: vi.fn(), dismiss: vi.fn() } }));
vi.mock("./notifications/channels", () => ({ allowsChannel: () => true }));
vi.mock("./projectNotifyGate", () => ({ projectAllows: () => true }));
vi.mock("./notifications/typingHold", () => ({ holdsToasts: () => false, whenToastsReleased: () => {} }));

import { useLiveToasts } from "./notifications/liveToasts";
import { dismissCards } from "./notifications/toast";
import { makeTerminal } from "./paneTree";
import { notePinnedTab } from "./pinnedTabNote";

beforeEach(() => dismissCards());

it("is one quiet note that leaves by itself, however often the key is pressed", () => {
  const close = vi.fn();
  notePinnedTab(makeTerminal("t2", "Terminal 2"), close);
  notePinnedTab(makeTerminal("t2", "Terminal 2"), close);
  const { toasts } = useLiveToasts.getState();
  expect(toasts).toHaveLength(1);
  expect(toasts[0]).toMatchObject({ kind: "info", title: "Terminal 2 is pinned, so it stays open", count: 1, duration: 5000 });
  expect(toasts[0].actions.map((a) => a.label)).toEqual(["Unpin and close"]);
  toasts[0].actions[0].onClick();
  expect(close).toHaveBeenCalledWith("t2");
});
