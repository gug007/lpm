import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendNow: vi.fn(),
  toast: vi.fn(),
  success: vi.fn(),
  focusProjectTerminal: vi.fn(),
  keepAsDraft: vi.fn(),
  deleteMessage: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  SendLaterAdd: mocks.add,
  SendLaterRemove: mocks.remove,
  SendLaterSendNow: mocks.sendNow,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.error, success: mocks.success }) }));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ focusProjectTerminal: mocks.focusProjectTerminal }) },
}));
vi.mock("./closeout", () => ({ keepAsDraft: mocks.keepAsDraft }));
vi.mock("../store/messageHistory", () => ({ deleteMessage: mocks.deleteMessage }));

import {
  cancelScheduled,
  editScheduled,
  keepScheduledAsDraft,
  registerComposerHost,
  sendScheduledNow,
} from "./actions";
import { setHold, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";

const item: ScheduledPrompt = {
  id: "p1",
  projectName: "api",
  historyKey: "hk-1",
  terminalLabel: "Terminal 1",
  agent: "claude",
  text: "next step",
  images: {},
  dueAt: 0,
  createdAt: 0,
  state: "due",
  kind: "time",
  force: false,
};

beforeEach(() => {
  mocks.sendNow.mockReset().mockResolvedValue(undefined);
  mocks.toast.mockReset();
  mocks.success.mockReset();
  mocks.focusProjectTerminal.mockReset();
  mocks.keepAsDraft.mockReset().mockResolvedValue("draft-9");
  mocks.deleteMessage.mockReset();
  setHold(item.id, null);
  useTerminalTargets.getState().setProjectTargets("api", [
    { id: "pty-7", label: "Terminal 1", emoji: "", historyKey: "hk-1" },
  ]);
});

describe("sendScheduledNow", () => {
  it("sends a prompt held behind a busy agent without a word", () => {
    setHold(item.id, "busy");
    sendScheduledNow(item);
    expect(mocks.sendNow).toHaveBeenCalledWith("p1");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("shows the question a prompt is held behind instead of answering it", () => {
    setHold(item.id, "asking");
    sendScheduledNow(item);
    expect(mocks.sendNow).toHaveBeenCalledWith("p1");
    expect(mocks.toast).toHaveBeenCalledWith(
      "Terminal 1 is waiting for your answer",
      expect.objectContaining({ description: expect.stringContaining("right after") }),
    );
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
  });
});

describe("sendScheduledNow with no agent running", () => {
  it("says so instead of doing nothing", () => {
    setHold(item.id, "starting");
    sendScheduledNow(item);
    expect(mocks.toast).toHaveBeenCalledWith(
      "Terminal 1 isn't running",
      expect.objectContaining({ description: expect.stringContaining("Start it again") }),
    );
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
  });
});

describe("taking a prompt off the schedule", () => {
  const HOUR = 3_600_000;
  const hourly: ScheduledPrompt = { ...item, state: "scheduled", dueAt: Date.now() + 2 * HOUR, repeatMs: HOUR };

  async function undoCancel(prompt: ScheduledPrompt) {
    mocks.remove.mockReset().mockResolvedValue(prompt);
    await cancelScheduled(prompt);
    const { action } = mocks.toast.mock.calls.at(-1)![1] as { action: { onClick: () => void } };
    action.onClick();
    await vi.waitFor(() => expect(mocks.add).toHaveBeenCalled());
  }

  beforeEach(() => {
    mocks.add.mockReset().mockResolvedValue(hourly);
    mocks.error.mockReset();
  });

  it("undo puts it back with its time and repeat", async () => {
    await undoCancel(hourly);
    expect(mocks.add).toHaveBeenCalledWith(
      expect.objectContaining({ text: "next step", dueAt: hourly.dueAt, repeatMs: HOUR, kind: "time" }),
    );
  });

  it("undo still waits for the other tab it waited on", async () => {
    const after = { projectName: "api", historyKey: "hk-2", label: "Claude" };
    await undoCancel({ ...item, kind: "done", after });
    const sent = mocks.add.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "done", after });
    expect(sent.dueAt).toBeLessThanOrEqual(Date.now());
  });

  it("says when undo couldn't put it back", async () => {
    mocks.add.mockRejectedValue("the disk is full");
    await undoCancel(hourly);
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Couldn't put it back: the disk is full"));
  });

  it("edit hands the input its time, repeat, place and wait", async () => {
    const restore = vi.fn();
    const unregister = registerComposerHost("hk-1", { restore, openPicker: vi.fn(), openDrafts: vi.fn(() => true) });
    const after = { projectName: "api", historyKey: "hk-2", label: "Claude" };
    const queued: ScheduledPrompt = { ...hourly, kind: "done", createdAt: 42, after };
    mocks.remove.mockReset().mockResolvedValue(queued);
    await editScheduled(queued);
    expect(restore).toHaveBeenCalledWith("next step", {}, {
      todoId: undefined,
      edited: { dueAt: hourly.dueAt, repeatMs: HOUR, createdAt: 42, kind: "done", after },
    });
    unregister();
  });

  it("undo gives a queued prompt its place back", async () => {
    await undoCancel({ ...item, kind: "done", createdAt: 42 });
    expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({ createdAt: 42 }));
  });
});

describe("Saved to Drafts", () => {
  const missed = { ...item, text: "Refactor the session restore so a pane keeps its split ratio after reload", images: { "1": "/a.png" } };

  function host() {
    return { restore: vi.fn(), openPicker: vi.fn(), openDrafts: vi.fn(() => true) };
  }

  async function saveMissed() {
    await keepScheduledAsDraft(missed);
    const [title, opts] = mocks.success.mock.calls.at(-1)!;
    return { title, opts } as {
      title: string;
      opts: { description: string; cancel: { label: string; onClick: () => void }; action: { label: string; onClick: () => void } };
    };
  }

  it("says where the prompt went and offers Open Drafts and Undo", async () => {
    const { title, opts } = await saveMissed();
    expect(title).toBe("Saved to Drafts");
    expect(opts.description).toBe("“Refactor the session restore so a pane keeps its split rati…”");
    expect(opts.cancel.label).toBe("Open Drafts");
    expect(opts.action.label).toBe("Undo");
  });

  it("undo takes the draft back out and into its input", async () => {
    const h = host();
    const unregister = registerComposerHost("hk-1", h);
    const { opts } = await saveMissed();
    opts.action.onClick();
    expect(mocks.deleteMessage).toHaveBeenCalledWith("draft-9");
    expect(h.restore).toHaveBeenCalledWith(missed.text, missed.images, {});
    unregister();
  });

  it("undo keeps the draft when its input isn't open here", async () => {
    useTerminalTargets.getState().setProjectTargets("api", []);
    const { opts } = await saveMissed();
    opts.action.onClick();
    expect(mocks.deleteMessage).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith("Kept as a draft", expect.anything());
  });

  it("opens Drafts in the input on screen", async () => {
    const h = host();
    const unregister = registerComposerHost("hk-1", h);
    const { opts } = await saveMissed();
    opts.cancel.onClick();
    expect(h.openDrafts).toHaveBeenCalledTimes(1);
    expect(mocks.focusProjectTerminal).not.toHaveBeenCalled();
    unregister();
  });

  it("brings an input that is off screen back into view for Drafts", async () => {
    const h = { ...host(), openDrafts: vi.fn(() => false) };
    const unregister = registerComposerHost("hk-1", h);
    const { opts } = await saveMissed();
    opts.cancel.onClick();
    expect(h.openDrafts).toHaveBeenCalledTimes(1);
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
    unregister();
  });

  it("brings its terminal into view and opens Drafts once the input shows", async () => {
    const { opts } = await saveMissed();
    opts.cancel.onClick();
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
    const h = host();
    const unregister = registerComposerHost("hk-1", h);
    expect(h.openDrafts).toHaveBeenCalledTimes(1);
    unregister();
    const again = host();
    registerComposerHost("hk-1", again)();
    expect(again.openDrafts).not.toHaveBeenCalled();
  });
});
