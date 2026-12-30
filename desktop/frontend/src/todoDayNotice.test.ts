// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  info: vi.fn(),
  dismiss: vi.fn(),
  open: vi.fn(),
  run: vi.fn(),
  allows: vi.fn((_project: unknown, _needsYou: boolean) => true),
}));
vi.mock("./mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("./notifications/toast", () => ({ toast: { info: h.info, dismiss: h.dismiss } }));
vi.mock("./store/todos", async () => {
  const { create } = await import("zustand");
  return { useTodos: create(() => ({ items: [] as unknown[], rev: -1 })), openTodosView: h.open };
});
vi.mock("./store/settings", async () => {
  const { create } = await import("zustand");
  const useSettingsStore = create(() => ({}));
  return { useSettingsStore, getSettings: () => useSettingsStore.getState() };
});
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ projects: [] }) } }));
vi.mock("./projectNotifyGate", () => ({ projectAllows: h.allows }));
vi.mock("./todoRun", () => ({ runTodoAsUsual: h.run }));

import { useSettingsStore } from "./store/settings";
import { useTodos } from "./store/todos";
import { watchTodoDay } from "./todoDayNotice";

let rev = 0;
const todo = (id: string, patch: object = {}) => ({
  id,
  project: "shop",
  text: `Do ${id}`,
  status: "todo",
  rank: 0,
  createdAt: 0,
  nextOn: "",
  cameUp: "",
  ...patch,
});
const list = (...items: object[]) => useTodos.setState({ items, rev: ++rev } as never);
const hidden = (is: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, value: is });
  document.dispatchEvent(new Event("visibilitychange"));
};

let stop = () => {};
const start = () => {
  stop();
  stop = watchTodoDay();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 29, 9));
  vi.clearAllMocks();
  h.allows.mockReturnValue(true);
  localStorage.clear();
  useTodos.setState({ items: [], rev: -1 } as never);
  useSettingsStore.setState({ quietHours: undefined });
  hidden(false);
});

afterEach(() => {
  h.info.mock.lastCall?.[1].onClose();
  stop();
  vi.useRealTimers();
});

describe("watchTodoDay", () => {
  // Each case has a day of its own: a day is told once however often it's watched.
  const on = (day: number) => {
    vi.setSystemTime(new Date(2027, 0, day, 9));
    return `2027-01-0${day}`;
  };

  it("tells once which to-do was set for today, with Run and Open", () => {
    const day = on(1);
    start();
    expect(h.info).not.toHaveBeenCalled();
    list(todo("a", { cameUp: day }), todo("b", { cameUp: "" }));
    const [title, options] = h.info.mock.lastCall!;
    expect(title).toBe("Set for today: Do a");
    expect(options).toMatchObject({ description: "shop · To-do", event: "todoDay", duration: Infinity });
    expect(options.actions.map((a: { label: string }) => a.label)).toEqual(["Run with Claude", "Open"]);
    options.actions[0].onClick();
    expect(h.run).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), "claude");
    options.actions[1].onClick();
    expect(h.open).toHaveBeenCalledWith("a");

    options.onClose();
    list(todo("a", { cameUp: day }), todo("c", { cameUp: day }));
    start();
    expect(h.info).toHaveBeenCalledTimes(1);
  });

  it("puts several in one that opens To-dos, and offers no Run in the Inbox", () => {
    let day = on(2);
    start();
    list(...["a", "b", "c"].map((id, rank) => todo(id, { cameUp: day, rank })));
    expect(h.info).toHaveBeenCalledTimes(1);
    const [title, options] = h.info.mock.lastCall!;
    expect(title).toBe("3 to-dos are set for today");
    expect(options.description).toBe("Do a, Do b and 1 more");
    options.actions[0].onClick();
    expect(h.open).toHaveBeenCalledWith();

    list(todo("b", { cameUp: day }));
    expect(h.info.mock.lastCall![0]).toBe("Set for today: Do b");
    list(todo("b", { cameUp: day, status: "running" }));
    expect(h.dismiss).toHaveBeenCalledWith("todo-day");
    h.info.mock.lastCall![1].onClose();

    day = on(3);
    list(todo("i", { cameUp: day, project: "" }));
    expect(h.info.mock.lastCall![1].description).toBe("Inbox · To-do");
    expect(h.info.mock.lastCall![1].actions).toHaveLength(1);
  });

  it("waits for a look at lpm, and for the backend to bring them up", () => {
    const day = on(4);
    hidden(true);
    start();
    list(todo("a", { cameUp: "", nextOn: day }));
    hidden(false);
    expect(h.info).not.toHaveBeenCalled();
    list(todo("a", { cameUp: day }));
    expect(h.info).toHaveBeenCalledTimes(1);
  });

  it("says nothing of ones done first or in a muted project", () => {
    const day = on(5);
    h.allows.mockReturnValue(false);
    start();
    list(todo("a", { cameUp: day }), todo("b", { cameUp: day, status: "done", project: "" }));
    expect(h.info).not.toHaveBeenCalled();
  });

  it("holds it through quiet hours", () => {
    const day = on(6);
    vi.setSystemTime(new Date(2027, 0, 6, 7));
    useSettingsStore.setState({ quietHours: { on: true, from: "22:00", to: "08:00" } });
    start();
    list(todo("a", { cameUp: day }));
    vi.advanceTimersByTime(59 * 60_000);
    expect(h.info).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(h.info).toHaveBeenCalledTimes(1);
  });
});
