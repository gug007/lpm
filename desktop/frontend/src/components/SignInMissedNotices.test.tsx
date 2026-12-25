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
}));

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

import { SignInMissedNotices } from "./SignInMissedNotices";

const missed = (over: Partial<MissedSignIn> = {}): MissedSignIn => ({
  id: "m1",
  agent: "Codex",
  project: "saas-app",
  site: "linear.app",
  stage: "asking",
  minutes: 5,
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
});
