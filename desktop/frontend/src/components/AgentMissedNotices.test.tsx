// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "../notifications/types";
import type { MissedAgentRequest } from "../peer/agentFilesWords";

const mocks = vi.hoisted(() => ({
  missed: [] as MissedAgentRequest[],
  changed: () => {},
  close: vi.fn((_id: string) => Promise.resolve()),
  reveal: vi.fn((..._args: unknown[]) => Promise.resolve("main")),
  toasts: [] as (ToastOptions & { title: string })[],
}));

vi.mock("../revealTerminal", () => ({ revealTerminal: mocks.reveal }));
vi.mock("../../bridge/commands", () => ({
  PeerAgentMissed: () => Promise.resolve(mocks.missed),
  PeerAgentMissedClose: mocks.close,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (event: string, changed: () => void) => {
    if (event === "agent-request-missed") mocks.changed = changed;
    return () => {};
  },
}));
vi.mock("../notifications/toast", () => ({
  toast: {
    warning: (title: string, options: ToastOptions) => void mocks.toasts.push({ ...options, title }),
    dismiss: (id: string) => {
      mocks.toasts = mocks.toasts.filter((t) => t.id !== id);
    },
  },
}));

import { AgentMissedNotices } from "./AgentMissedNotices";

const missed = (over: Partial<MissedAgentRequest> = {}) =>
  ({
    id: "r1",
    kind: "run",
    command: "pnpm test",
    cwd: "Studio:~/app",
    machine: "Studio",
    agent: "Claude",
    project: "saas-app",
    pane: "pty-1",
    tabGrant: true,
    minutes: 5,
    ...over,
  }) as MissedAgentRequest;

let root: Root;
const show = async (...list: MissedAgentRequest[]) => {
  mocks.missed = list;
  await act(async () => root.render(<AgentMissedNotices />));
  await act(async () => mocks.changed());
};

beforeEach(() => {
  mocks.toasts = [];
  mocks.close.mockClear();
  mocks.reveal.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("AgentMissedNotices", () => {
  it("shows each request once, until it's closed", async () => {
    await show(missed());
    await act(async () => mocks.changed());
    expect(mocks.toasts).toHaveLength(1);
    expect(mocks.toasts[0]).toMatchObject({
      title: "No one answered Claude in saas-app",
      description: "It stopped waiting to run “pnpm test” on Studio after 5 minutes.",
    });
    mocks.toasts[0].onClose?.();
    expect(mocks.close).toHaveBeenCalledWith("r1");
  });

  it("takes you to the tab that asked", async () => {
    await show(missed());
    expect(mocks.toasts[0].action?.label).toBe("Show tab");
    mocks.toasts[0].action?.onClick();
    expect(mocks.reveal).toHaveBeenCalledWith("saas-app", "pty-1");
  });

  it("offers no tab when lpm couldn't tell which one asked", async () => {
    await show(missed({ agent: "", project: "", pane: "" }));
    expect(mocks.toasts[0].action).toBeUndefined();
  });

  it("goes when the request is answered after all", async () => {
    await show(missed());
    await show();
    expect(mocks.toasts).toHaveLength(0);
    expect(mocks.close).not.toHaveBeenCalled();
  });
});
