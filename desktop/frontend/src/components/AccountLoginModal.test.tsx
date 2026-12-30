// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountLoginStatus } from "../accountLoginStatus";

const stopTerminal = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../bridge/commands", () => ({ StopTerminal: stopTerminal }));
const pty = vi.hoisted(() => ({ output: {} as Record<string, (data: string) => void>, exit: (() => {}) as (code: number) => void }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (data: string) => void) => {
    pty.output[name] = cb;
    return () => delete pty.output[name];
  },
}));
vi.mock("./InteractivePane", () => ({
  InteractivePane: ({ onExit }: { onExit: (code: number) => void }) => {
    pty.exit = onExit;
    return null;
  },
}));

import { AccountLoginModal } from "./AccountLoginModal";

const WAITING: AccountLoginStatus = { signedIn: false, email: "", planLabel: "" };
const SIGNED_IN: AccountLoginStatus = { signedIn: true, email: "ada@example.com", planLabel: "Max 20x" };
const SAME_AS_MAIN: AccountLoginStatus = { ...SIGNED_IN, sameAsName: "Main login" };
const account = { id: "work", label: "Work" };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function render(
  status: AccountLoginStatus,
  refresh = vi.fn(() => Promise.resolve()),
  onClose = vi.fn(),
  startLogin: (id: string) => Promise<string> = () => new Promise(() => {}),
  projects?: string[],
) {
  act(() =>
    root.render(
      <AccountLoginModal
        tool="claude"
        account={account}
        startLogin={startLogin}
        status={status}
        projects={projects}
        refresh={refresh}
        onClose={onClose}
      />,
    ),
  );
  return { refresh, onClose };
}

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
}

function pressEscape() {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

describe("AccountLoginModal", () => {
  it("waits for the browser, reading the account every two seconds", () => {
    const { refresh } = render(WAITING);
    expect(document.body.textContent).toContain("Waiting for the browser…");
    expect(document.body.textContent).toContain("Finish in your browser. If it asks for a code, paste it below.");
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(4000));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("closes only through Cancel while waiting", () => {
    const { onClose } = render(WAITING);
    pressEscape();
    act(() => (document.querySelector("[data-modal-overlay] > div") as HTMLElement).click());
    expect(onClose).not.toHaveBeenCalled();
    act(() => button("Cancel")!.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("confirms the sign-in, refreshes the accounts at once and stops polling", () => {
    const refresh = vi.fn(() => Promise.resolve());
    const onClose = vi.fn();
    render(WAITING, refresh, onClose);
    render(SIGNED_IN, refresh, onClose);
    expect(document.body.textContent).toContain("Signed in as ada@example.com · Max 20x");
    expect(refresh).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(6000));
    expect(refresh).toHaveBeenCalledOnce();
    expect(button("Cancel")).toBeUndefined();
    pressEscape();
    expect(onClose).toHaveBeenCalledOnce();
    act(() => button("Done")!.click());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("keeps waiting while the login is the same Claude account as another profile", () => {
    const { refresh, onClose } = render(SAME_AS_MAIN);
    expect(document.body.textContent).toContain(
      "Signed in as ada@example.com, the same Claude account as Main login",
    );
    expect(document.body.textContent).toContain("Switch accounts on claude.ai");
    expect(document.body.textContent).not.toContain("Signed in as ada@example.com · Max 20x");
    expect(button("Done")).toBeUndefined();
    pressEscape();
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(4000));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("is done once the profile signs in as an account of its own", () => {
    const refresh = vi.fn(() => Promise.resolve());
    const onClose = vi.fn();
    render(SAME_AS_MAIN, refresh, onClose);
    render(SIGNED_IN, refresh, onClose);
    expect(document.body.textContent).toContain("Signed in as ada@example.com · Max 20x");
    expect(document.body.textContent).not.toContain("Switch accounts on claude.ai");
    act(() => button("Done")!.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("starts the sign-in over from Sign in again, stopping the first terminal", async () => {
    let n = 0;
    const startLogin = vi.fn(() => Promise.resolve(`claude-login-${++n}`));
    stopTerminal.mockClear();
    render(SAME_AS_MAIN, undefined, undefined, startLogin);
    await act(async () => {});
    expect(startLogin).toHaveBeenCalledOnce();
    await act(async () => button("Sign in again")!.click());
    expect(startLogin).toHaveBeenCalledTimes(2);
    expect(stopTerminal).toHaveBeenCalledWith("claude-login-1");
    expect(stopTerminal).not.toHaveBeenCalledWith("claude-login-2");
  });

  it("waits for a new sign-in when the account already has one of its own", async () => {
    const startLogin = () => Promise.resolve("claude-login-1");
    render(SIGNED_IN, undefined, undefined, startLogin);
    await act(async () => {});
    expect(document.body.textContent).toContain("Signed in as ada@example.com now. Waiting for the browser…");
    expect(button("Done")).toBeUndefined();
    render({ ...SIGNED_IN, email: "grace@example.com" }, undefined, undefined, startLogin);
    expect(button("Use this one")).toBeDefined();
  });

  it("warns when the account comes back as someone else, and starts over from there", async () => {
    let n = 0;
    const startLogin = vi.fn(() => Promise.resolve(`claude-login-${++n}`));
    const other = { ...SIGNED_IN, email: "grace@example.com" };
    const show = (status: AccountLoginStatus) => render(status, undefined, undefined, startLogin, ["shop", "docs"]);
    show(SIGNED_IN);
    await act(async () => {});
    show(other);
    expect(document.body.textContent).toContain("Work was ada@example.com and is now grace@example.com");
    expect(document.body.textContent).toContain(
      "shop and docs will run on this login. Switch accounts on claude.ai to go back to the old one.",
    );
    expect(button("Done")).toBeUndefined();
    expect(button("Use this one")).toBeDefined();

    await act(async () => button("Sign in again")!.click());
    expect(startLogin).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain("Signed in as grace@example.com now. Waiting for the browser…");
    expect(button("Cancel")).toBeDefined();
    show(SIGNED_IN);
    expect(document.body.textContent).toContain("Signed in as ada@example.com · Max 20x");
    expect(button("Done")).toBeDefined();
  });

  it("knows a signed-out account by the email it still has", () => {
    render({ ...WAITING, email: "ada@example.com" });
    render({ ...SIGNED_IN, email: "grace@example.com" });
    expect(document.body.textContent).toContain("Work was ada@example.com and is now grace@example.com");
  });

  it("is done when the same account signs in again", async () => {
    render(SIGNED_IN, undefined, undefined, () => Promise.resolve("claude-login-1"));
    await act(async () => {});
    await act(async () => pty.exit(0));
    expect(document.body.textContent).toContain("Signed in as ada@example.com · Max 20x");
    expect(button("Done")).toBeDefined();
  });

  it("offers another go when the sign-in stops without finishing", async () => {
    let n = 0;
    const startLogin = vi.fn(() => Promise.resolve(`claude-login-${++n}`));
    const { refresh } = render(SIGNED_IN, undefined, undefined, startLogin);
    await act(async () => {});
    await act(async () => pty.exit(1));
    expect(document.body.textContent).toContain("The sign-in stopped before it finished");
    expect(button("Done")).toBeUndefined();
    refresh.mockClear();
    act(() => vi.advanceTimersByTime(6000));
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => button("Sign in again")!.click());
    expect(startLogin).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain("Waiting for the browser…");
    refresh.mockClear();
    act(() => vi.advanceTimersByTime(2000));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("offers the link claude prints, for a private window", async () => {
    render(WAITING, undefined, undefined, () => Promise.resolve("claude-login-1"));
    await act(async () => {});
    expect(button("Copy link")).toBeUndefined();
    const link = "https://claude.com/cai/oauth/authorize?code=true&code_challenge=abc&state=xyz";
    act(() => pty.output["pty-output-claude-login-1"](`If the browser didn't open, visit: ${link}\r\n`));
    expect(button("Copy link")).toBeDefined();
  });

  it("offers Sign in again only while the login is shared", () => {
    render(WAITING);
    expect(button("Sign in again")).toBeUndefined();
    render(SIGNED_IN);
    expect(button("Sign in again")).toBeUndefined();
  });
});
