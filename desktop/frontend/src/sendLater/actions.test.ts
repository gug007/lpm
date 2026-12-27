// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendNow: vi.fn(),
  toast: vi.fn(),
  success: vi.fn(),
  focusProjectTerminal: vi.fn(),
  keepAsDraft: vi.fn(),
  unsaveDraft: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
  edit: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  selectProject: vi.fn(),
  setView: vi.fn(),
  setOpen: vi.fn(),
  projects: [{ name: "api" }] as { name: string }[],
}));

vi.mock("../../bridge/commands", () => ({
  SendLaterAdd: mocks.add,
  SendLaterEdit: mocks.edit,
  SendLaterRemove: mocks.remove,
  SendLaterSendNow: mocks.sendNow,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.error, success: mocks.success, warning: mocks.warning }) }));
vi.mock("../store/app", () => ({
  useAppStore: {
    getState: () => ({
      focusProjectTerminal: mocks.focusProjectTerminal,
      selectProject: mocks.selectProject,
      setView: mocks.setView,
      projects: mocks.projects,
    }),
  },
}));
vi.mock("../store/composer", () => ({ useComposerStore: { getState: () => ({ setOpen: mocks.setOpen }) } }));
vi.mock("./closeout", () => ({ keepAsDraft: mocks.keepAsDraft }));
vi.mock("../store/messageHistory", () => ({ unsaveDraft: mocks.unsaveDraft }));

import {
  cancelScheduled,
  editScheduled,
  keepScheduledAsDraft,
  newTimeFor,
  registerComposerHost,
  sendScheduledNow,
  showScheduled,
} from "./actions";
import { setHold, useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { GLOBAL_TERMINALS_KEY } from "../terminals";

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

function host(onScreen = true) {
  return {
    restore: vi.fn(),
    onScreen: () => onScreen,
    openPicker: vi.fn(() => onScreen),
    openDrafts: vi.fn(() => onScreen),
    openScheduled: vi.fn(() => onScreen),
  };
}

beforeEach(() => {
  mocks.sendNow.mockReset().mockResolvedValue(undefined);
  mocks.toast.mockReset();
  mocks.success.mockReset();
  mocks.warning.mockReset();
  mocks.focusProjectTerminal.mockReset();
  mocks.selectProject.mockReset();
  mocks.setView.mockReset();
  mocks.keepAsDraft.mockReset().mockResolvedValue({ id: "draft-9", before: null });
  mocks.unsaveDraft.mockReset().mockResolvedValue(undefined);
  mocks.projects = [{ name: "api" }];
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
    const { restore, ...rest } = host();
    const unregister = registerComposerHost("hk-1", { restore, ...rest });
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

  it("edit leaves a timed prompt on the schedule, held until it's saved", async () => {
    const { restore, ...rest } = host();
    const unregister = registerComposerHost("hk-1", { restore, ...rest });
    mocks.remove.mockReset();
    mocks.edit.mockReset().mockResolvedValue(undefined);
    await editScheduled(hourly);
    expect(mocks.edit.mock.calls).toEqual([["p1", true]]);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(restore.mock.calls).toEqual([["next step", {}, expect.objectContaining({ editing: "p1" })]]);
    unregister();
  });

  it("undo gives a queued prompt its place back", async () => {
    await undoCancel({ ...item, kind: "done", createdAt: 42 });
    expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({ createdAt: 42 }));
  });
});

describe("Saved to Drafts", () => {
  const missed = { ...item, text: "Refactor the session restore so a pane keeps its split ratio after reload", images: { "1": "/a.png" } };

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
    expect(mocks.unsaveDraft).toHaveBeenCalledWith(expect.objectContaining({ id: "draft-9", before: null }));
    expect(h.restore).toHaveBeenCalledWith(missed.text, missed.images, { draftId: undefined });
    unregister();
  });

  it("undo keeps the draft when its input isn't open here", async () => {
    useTerminalTargets.getState().setProjectTargets("api", []);
    const { opts } = await saveMissed();
    opts.action.onClick();
    expect(mocks.unsaveDraft).not.toHaveBeenCalled();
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
    const h = host(false);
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

describe("a missed prompt acted on from its notice", () => {
  const missed: ScheduledPrompt = { ...item, state: "missed" };
  const closeTabs = () => useTerminalTargets.setState({ byProject: {} });
  const openTabs = () =>
    useTerminalTargets.getState().setProjectTargets("api", [{ id: "pty-7", label: "Terminal 1", emoji: "", historyKey: "hk-1" }]);

  beforeEach(() => {
    vi.useFakeTimers();
    useSendLater.setState({ items: [missed] });
    return () => vi.useRealTimers();
  });

  it("picks a new time in an input on screen", () => {
    const h = host();
    const unregister = registerComposerHost("hk-1", h);
    newTimeFor(missed);
    expect(h.openPicker).toHaveBeenCalledWith(missed);
    expect(mocks.focusProjectTerminal).not.toHaveBeenCalled();
    unregister();
  });

  it("opens a closed project, its tab, then the picker once the input shows", () => {
    closeTabs();
    newTimeFor(missed);
    expect(mocks.selectProject).toHaveBeenCalledWith("api");
    vi.advanceTimersByTime(8_000);
    openTabs();
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
    const h = host();
    const unregister = registerComposerHost("hk-1", h);
    expect(h.openPicker).toHaveBeenCalledWith(missed);
    unregister();
  });

  it("goes to the global Terminals for a prompt of theirs", async () => {
    closeTabs();
    const global = { ...missed, projectName: GLOBAL_TERMINALS_KEY };
    newTimeFor(global);
    expect(mocks.setView).toHaveBeenCalledWith("terminals");
    expect(mocks.selectProject).not.toHaveBeenCalled();
    sendScheduledNow(global);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.setView).toHaveBeenCalledTimes(2);
  });

  it("says where the prompt is when its terminal never comes back", () => {
    closeTabs();
    newTimeFor(missed);
    vi.advanceTimersByTime(20_000);
    expect(mocks.warning).toHaveBeenCalledWith(
      "Couldn't open Terminal 1",
      expect.objectContaining({ description: expect.stringContaining("History › Scheduled") }),
    );
  });

  it("leaves it to the notice of a closed tab once the prompt became a draft", () => {
    closeTabs();
    newTimeFor(missed);
    useSendLater.setState({ items: [] });
    vi.advanceTimersByTime(20_000);
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it("moves a prompt of a computer that isn't connected from the input on screen", () => {
    mocks.projects = [];
    closeTabs();
    const h = host();
    const unregister = registerComposerHost("hk-other", h);
    newTimeFor(missed);
    expect(h.openPicker).toHaveBeenCalledWith(missed);
    expect(mocks.selectProject).not.toHaveBeenCalled();
    unregister();
  });

  it("says a closed project opens before the prompt goes in", async () => {
    closeTabs();
    sendScheduledNow(missed);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.sendNow).toHaveBeenCalledWith("p1");
    expect(mocks.toast).toHaveBeenCalledWith("Opening Terminal 1", expect.anything());
  });

  it("says only that it failed when it did", async () => {
    closeTabs();
    mocks.sendNow.mockRejectedValue("it's gone");
    sendScheduledNow(missed);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.error).toHaveBeenCalledWith("Couldn't send it: it's gone");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("says what holds it once it was tried", () => {
    sendScheduledNow(missed);
    expect(mocks.toast).not.toHaveBeenCalled();
    setHold("p1", "asking");
    const [title, { action }] = mocks.toast.mock.calls.at(-1)!;
    expect(title).toBe("Terminal 1 is waiting for your answer");
    expect(mocks.focusProjectTerminal).not.toHaveBeenCalled();
    action.onClick();
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
  });

  it("gives an agent that is still starting a while before saying it isn't running", () => {
    sendScheduledNow(missed);
    setHold("p1", "starting");
    expect(mocks.toast).not.toHaveBeenCalled();
    vi.advanceTimersByTime(11_000);
    expect(mocks.toast).toHaveBeenCalledWith("Terminal 1 isn't running", expect.anything());
  });

  it("shows several in the History of an input on screen, else brings one into view", () => {
    const h = host();
    const unregister = registerComposerHost("hk-other", h);
    showScheduled([missed]);
    expect(h.openScheduled).toHaveBeenCalled();
    expect(mocks.focusProjectTerminal).not.toHaveBeenCalled();
    unregister();
    showScheduled([missed]);
    expect(mocks.focusProjectTerminal).toHaveBeenCalledWith("api", "pty-7");
    const own = host();
    const leave = registerComposerHost("hk-1", own);
    expect(own.openScheduled).toHaveBeenCalled();
    leave();
  });
});
