// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  warning: vi.fn(),
  dismiss: vi.fn(),
  notify: vi.fn(),
  sendNow: vi.fn(),
  newTime: vi.fn(),
  showAll: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../notifications/toast", () => ({ toast: { warning: mocks.warning, dismiss: mocks.dismiss } }));
vi.mock("../projectNotifyGate", () => ({ notifyUnattended: mocks.notify }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ projects: [{ name: "api" }] }) } }));
vi.mock("../components/ProjectNameDisplay", () => ({ tabHomeName: (name: string) => name }));
vi.mock("./actions", () => ({ sendScheduledNow: mocks.sendNow, newTimeFor: mocks.newTime, showScheduled: mocks.showAll }));

import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { announceMissed } from "./missedNotice";
import { HOUR } from "./time";

const NOW = new Date(2026, 5, 10, 22, 0, 0).getTime();

const missed = (id: string, dueAt = NOW - HOUR): ScheduledPrompt => ({
  id,
  projectName: "api",
  historyKey: `hk-${id}`,
  terminalLabel: "Claude",
  agent: "claude",
  text: `prompt ${id}`,
  images: {},
  dueAt,
  createdAt: 0,
  state: "missed",
  kind: "time",
  force: false,
});

interface Shown {
  id: string;
  description: string;
  duration?: number;
  onClose: () => void;
  action: { label: string; onClick: () => void };
  actions?: { label: string; onClick: () => void }[];
}
const last = () => {
  const [title, options] = mocks.warning.mock.calls.at(-1)! as [string, Shown];
  return { title, ...options };
};
const keep = (...items: ScheduledPrompt[]) => useSendLater.setState({ items });
const miss = (...items: ScheduledPrompt[]) => {
  keep(...items);
  announceMissed(items, false);
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  mocks.dismiss.mockImplementation(() => last().onClose());
  return () => {
    if (mocks.warning.mock.calls.length > 0) last().onClose();
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.useRealTimers();
  };
});

describe("the notice of a missed prompt", () => {
  it("sends it or picks a new time, and has no end of its own", () => {
    const one = missed("a");
    miss(one);
    expect(last().title).toBe("A scheduled prompt wasn't sent");
    expect(last().duration).toBeUndefined();
    expect(last().action.label).toBe("Send now");
    last().action.onClick();
    expect(mocks.sendNow).toHaveBeenCalledWith(one);
    expect(last().actions?.map((a) => a.label)).toEqual(["Pick a new time"]);
    last().actions![0].onClick();
    expect(mocks.newTime).toHaveBeenCalledWith(one);
  });

  it("has one button for several", () => {
    const items = [missed("a"), missed("b")];
    miss(...items);
    expect(last().title).toBe("2 scheduled prompts weren't sent");
    expect(last().action.label).toBe("Show them");
    expect(last().actions).toBeUndefined();
    last().action.onClick();
    expect(mocks.showAll).toHaveBeenCalledWith(items);
  });

  it("adds one missed later to the notice still up", () => {
    miss(missed("a"));
    miss(missed("a"), missed("b"));
    expect(last().title).toBe("2 scheduled prompts weren't sent");
    expect(new Set(mocks.warning.mock.calls.map(([, o]) => o.id)).size).toBe(1);
    expect(mocks.dismiss).not.toHaveBeenCalled();
  });

  it("drops a prompt dealt with elsewhere, and closes with the last", () => {
    miss(missed("a"), missed("b"));
    keep(missed("b"));
    expect(last().title).toBe("A scheduled prompt wasn't sent");
    expect(last().description).toContain("prompt b");
    expect(mocks.dismiss).not.toHaveBeenCalled();
    keep({ ...missed("b", NOW + HOUR), state: "scheduled" });
    expect(mocks.dismiss).toHaveBeenCalledTimes(1);
  });

  it("isn't shown again for a prompt left on hold, but is for one that misses a new time", () => {
    miss(missed("a"));
    last().onClose();
    miss(missed("a"));
    expect(mocks.warning).toHaveBeenCalledTimes(1);
    miss(missed("a", NOW - 1));
    expect(mocks.warning).toHaveBeenCalledTimes(2);
  });

  it("is shown again after a restart while nobody closed it", () => {
    miss(missed("a"));
    expect(window.localStorage.getItem("lpm:send-later:announced-missed:v2")).toBeNull();
  });

  it("names the day anew once it is another", () => {
    miss(missed("a"));
    expect(last().description).toContain("Today");
    vi.advanceTimersByTime(3 * HOUR);
    expect(last().description).toContain("Yesterday");
    expect(mocks.notify).toHaveBeenCalledTimes(1);
  });
});
