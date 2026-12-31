// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MissedSignIn } from "../signin";
import type { ToastOptions } from "../notifications/types";

type Shown = ToastOptions & { kind: string; title: string };

const mocks = vi.hoisted(() => ({
  missed: [] as MissedSignIn[],
  changed: () => {},
  close: vi.fn((_id: string) => Promise.resolve()),
  signIn: vi.fn((..._args: string[]) => Promise.resolve({ how: "done", note: "" })),
  signedIn: vi.fn((..._args: unknown[]) => Promise.resolve()),
  toasts: [] as Shown[],
  reveal: vi.fn((..._args: unknown[]) => Promise.resolve("main")),
  submit: vi.fn((..._args: unknown[]) => true),
}));

vi.mock("../revealTerminal", () => ({ revealTerminal: mocks.reveal }));

vi.mock("../../bridge/commands", () => ({
  SignInMissed: vi.fn(() => Promise.resolve(mocks.missed)),
  SignInMissedClose: mocks.close,
  SiteSignIn: mocks.signIn,
  SiteSignedIn: mocks.signedIn,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, changed: () => void) => {
    mocks.changed = changed;
    return () => {};
  },
}));
vi.mock("../notifications/toast", () => {
  const show = (kind: string) => (title: string, options: ToastOptions = {}) => {
    mocks.toasts = [
      ...mocks.toasts.filter((t) => t.id !== options.id),
      { id: "new", ...options, kind, title },
    ];
    return options.id ?? "new";
  };
  const kinds = ["warning", "info", "success", "error", "loading"];
  return {
    toast: {
      ...Object.fromEntries(kinds.map((kind) => [kind, show(kind)])),
      dismiss: (id: string) => {
        const gone = mocks.toasts.find((t) => t.id === id);
        mocks.toasts = mocks.toasts.filter((t) => t !== gone);
        gone?.onClose?.();
      },
    },
  };
});

import { registerProjectSubmit, useTerminalTargets } from "../store/terminalTargets";
import { SignInMissedNotices } from "./SignInMissedNotices";

const missed = (over: Partial<MissedSignIn> = {}): MissedSignIn => ({
  id: "m1",
  agent: "Codex",
  pane: "pty-1",
  project: "saas-app",
  site: "linear.app",
  stage: "asking",
  minutes: 5,
  at: Math.floor(Date.now() / 1000) - 12 * 60,
  machine: "",
  signIn: true,
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.toasts = [];
  mocks.close.mockClear();
  mocks.signIn.mockClear();
  mocks.signedIn.mockClear();
  mocks.reveal.mockClear();
  mocks.submit.mockClear();
  useTerminalTargets.setState({ byProject: {} });
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

async function show(...list: MissedSignIn[]) {
  mocks.missed = list;
  await act(async () => root.render(<SignInMissedNotices />));
  await act(async () => mocks.changed());
}

// As the toast's own buttons do: it closes, then the button acts.
async function press(action: "action" | "cancel") {
  const [shown] = mocks.toasts;
  mocks.toasts = [];
  await act(async () => {
    shown.onClose?.();
    shown[action]?.onClick();
  });
}

describe("SignInMissedNotices", () => {
  it("says once who stopped waiting for what, until it's closed", async () => {
    await show(missed());
    expect(mocks.toasts).toHaveLength(1);
    expect(mocks.toasts[0]).toMatchObject({
      kind: "warning",
      title: "No one answered Codex’s sign-in",
      description: "It stopped waiting for linear.app after 5 minutes.",
      action: { label: "Sign in now" },
    });
    mocks.toasts = [];
    await act(async () => mocks.changed());
    expect(mocks.toasts).toHaveLength(0);
  });

  it("forgets it when it's closed, and goes when lpm drops it", async () => {
    await show(missed());
    mocks.toasts[0].onClose?.();
    expect(mocks.close).toHaveBeenCalledWith("m1");

    mocks.close.mockClear();
    mocks.toasts = [];
    await show(missed({ id: "m2" }));
    await show();
    expect(mocks.toasts).toHaveLength(0);
    expect(mocks.close).not.toHaveBeenCalled();
  });

  it("signs the project's browser in without answering the old request", async () => {
    await show(missed());
    await press("action");
    expect(mocks.close).toHaveBeenCalledWith("m1");
    expect(mocks.signIn).toHaveBeenCalledWith("saas-app", "linear.app");
    expect(mocks.toasts[0]).toMatchObject({
      kind: "success",
      title: "saas-app’s agents are signed in to linear.app",
    });
  });

  it.each([
    ["action", true],
    ["cancel", false],
  ] as const)("waits on the person when lpm can't finish: %s", async (button, done) => {
    mocks.signIn.mockResolvedValueOnce({ how: "opened", note: "" });
    await show(missed());
    await press("action");
    expect(mocks.toasts[0]).toMatchObject({ duration: Infinity, action: { label: "Done" } });
    await press(button);
    expect(mocks.signedIn).toHaveBeenCalledTimes(1);
    expect(mocks.signedIn).toHaveBeenCalledWith("saas-app", "linear.app", done);
  });

  it("offers nothing to press for a paired server, which has no screen", async () => {
    await show(missed({ machine: "build-box", signIn: false, stage: "code" }));
    expect(mocks.toasts[0]).toMatchObject({
      title: "No one answered Codex’s sign-in on build-box",
      description: "It stopped waiting for the code from linear.app after 5 minutes.",
    });
    expect(mocks.toasts[0].action).toBeUndefined();
  });

  it("doesn't call it unanswered when the person never pressed Done", async () => {
    await show(missed({ stage: "signingIn", minutes: 9 }));
    expect(mocks.toasts[0]).toMatchObject({
      title: "Codex stopped waiting for your sign-in",
      description: "You didn’t press Done for linear.app. It gave up after 9 minutes.",
    });
  });

  describe("telling the agent that asked", () => {
    const open = (over = {}) => {
      registerProjectSubmit("saas-app", mocks.submit);
      const tab = { id: "pty-1", label: "Fix checkout", emoji: "", historyKey: "h1", agent: "codex", ...over };
      useTerminalTargets.setState({ byProject: { "saas-app": [tab] } });
    };
    afterEach(() => registerProjectSubmit("saas-app", null));

    it("stays with a way to tell it, which opens its tab and sends one message", async () => {
      open();
      await show(missed());
      await press("action");
      expect(mocks.toasts[0]).toMatchObject({
        kind: "success",
        title: "saas-app’s agents are signed in to linear.app",
        description: "Codex stopped waiting for it 12 minutes ago.",
        duration: Infinity,
        action: { label: "Tell Codex to carry on" },
      });
      await press("action");
      expect(mocks.reveal).toHaveBeenCalledWith("saas-app", "pty-1");
      expect(mocks.submit).toHaveBeenCalledTimes(1);
      expect(mocks.submit).toHaveBeenCalledWith(
        "pty-1",
        "linear.app is signed in now. Carry on with what you needed it for.",
        undefined,
      );
    });

    it("comes after Done too, and not after giving up", async () => {
      open();
      mocks.signIn.mockResolvedValue({ how: "finish", note: "" });
      await show(missed({ stage: "code" }));
      await press("action");
      await press("cancel");
      expect(mocks.toasts).toHaveLength(0);
      await show(missed({ id: "m2", stage: "signingIn" }));
      await press("action");
      await press("action");
      expect(mocks.toasts[0]).toMatchObject({ action: { label: "Tell Codex to carry on" } });
      mocks.signIn.mockResolvedValue({ how: "done", note: "" });
    });

    it.each([
      ["its tab is closed", () => useTerminalTargets.setState({ byProject: {} })],
      ["its agent was quit", () => open({ ended: true })],
    ])("isn't offered once %s", async (_why, close) => {
      close();
      await show(missed());
      await press("action");
      expect(mocks.toasts[0]).toMatchObject({ kind: "success" });
      expect(mocks.toasts[0].action).toBeUndefined();
    });
  });
});
