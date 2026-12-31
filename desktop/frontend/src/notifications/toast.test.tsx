// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExternalToast } from "sonner";

const sonner = vi.hoisted(() => ({ custom: vi.fn(), dismiss: vi.fn() }));
vi.mock("sonner", () => ({ toast: sonner }));

const settings = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("../store/settings", () => ({ getSettings: () => settings.current }));

import { findLiveToast, useLiveToasts } from "./liveToasts";
import { ToastCard } from "./ToastCard";
import { toast } from "./toast";

const presented = (): ExternalToast[] => sonner.custom.mock.calls.map((call) => call[1] as ExternalToast);

describe("toast", () => {
  beforeEach(() => {
    settings.current = {};
    useLiveToasts.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("keeps errors up until closed and lets other news time out", () => {
    const error = toast.error("Pull failed: Not possible to fast-forward");
    const success = toast.success("Saved");

    expect(presented().map((t) => t.duration)).toEqual([Infinity, 5000]);
    expect(findLiveToast(error)).toMatchObject({ title: "Pull failed", description: "Not possible to fast-forward" });
    expect(findLiveToast(success)).toMatchObject({ kind: "success", count: 1 });
  });

  it("counts a repeat on the card that's still up instead of stacking another", () => {
    const first = toast.error("AI returned an empty response");
    const second = toast.error("AI returned an empty response");

    expect(second).toBe(first);
    expect(useLiveToasts.getState().toasts).toHaveLength(1);
    expect(findLiveToast(first)?.count).toBe(2);
  });

  it("updates a toast in place when it's shown again under its id", () => {
    const id = toast.loading("Pulling web");
    toast.success("Pulled 3 commits", { id });

    expect(useLiveToasts.getState().toasts).toEqual([expect.objectContaining({ id, kind: "success", count: 1 })]);
  });

  it("keeps news turned off in the app out of the corner", () => {
    settings.current = { notificationChannels: { autoPull: { inApp: false } } };
    toast.success("Pulled 2 projects", { event: "autoPull" });

    expect(sonner.custom).not.toHaveBeenCalled();
  });

  it("holds toasts while the composer is being typed in", () => {
    settings.current = { holdToastsWhileTyping: true };
    vi.useFakeTimers();
    const composer = document.createElement("div");
    composer.setAttribute("data-terminal-composer", "");
    document.body.append(composer);

    composer.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    toast.success("Saved");
    expect(sonner.custom).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    expect(sonner.custom).toHaveBeenCalledOnce();
    composer.remove();
  });

  it("shows the answer to a shortcut pressed in the composer at once", () => {
    settings.current = { holdToastsWhileTyping: true };
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    const composer = document.createElement("div");
    composer.setAttribute("data-terminal-composer", "");
    document.body.append(composer);

    composer.dispatchEvent(new KeyboardEvent("keydown", { key: "Meta", metaKey: true, bubbles: true }));
    composer.dispatchEvent(new KeyboardEvent("keydown", { key: "=", metaKey: true, bubbles: true }));
    toast("Terminal text size 13");
    composer.dispatchEvent(new KeyboardEvent("keydown", { key: "=", ctrlKey: true, bubbles: true }));
    toast("Terminal text size 14");

    expect(sonner.custom).toHaveBeenCalledTimes(2);
    composer.remove();
  });

  it("forgets a toast sonner closed", () => {
    const id = toast.success("Saved");

    presented()[0].onDismiss?.({ id });

    expect(findLiveToast(id)).toBeUndefined();
  });

  it("tells its owner once a toast is gone, however it went", () => {
    const onClose = vi.fn();
    toast.success("Pulled 3 commits into web", { id: "pull", onClose });
    toast.success("Pulled 3 commits into web and 1 copy", { id: "pull", onClose });
    expect(onClose).not.toHaveBeenCalled();

    toast.dismiss("pull");
    toast.success("Pulled 2 commits into api", { id: "api", onClose });
    presented().at(-1)!.onAutoClose?.({ id: "api" });
    settings.current = { notificationChannels: { autoPull: { inApp: false } } };
    toast.success("Pulled 1 commit into web", { event: "autoPull", onClose });

    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("shows news again under an id that was just closed, whenever the old toast's close lands", () => {
    toast.loading("Creating 3 copies of web", { id: "copies" });
    toast.dismiss("copies");
    toast.success("Created 2 of 3 copies of web", { id: "copies" });

    const [first, second] = presented();
    first.onDismiss?.({ id: first.id! });

    expect(second.id).not.toBe(first.id);
    expect(findLiveToast("copies")).toMatchObject({ kind: "success", title: "Created 2 of 3 copies of web" });
  });

  it("closes on a button's click, unless its news still stands after it", () => {
    const answer = vi.fn();
    const id = toast.loading("lpm quits when 2 agents finish", {
      action: { label: "Answer Codex", onClick: answer, staysOpen: true },
      cancel: { label: "Don't quit", onClick: vi.fn() },
    });
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() => root.render(<ToastCard id={id} onToggleDetails={vi.fn()} onClose={() => toast.dismiss(id)} />));
    const click = (label: string) =>
      act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

    click("Answer Codex");
    expect(answer).toHaveBeenCalledTimes(1);
    expect(findLiveToast(id)).toBeDefined();
    click("Don't quit");
    expect(findLiveToast(id)).toBeUndefined();
    act(() => root.unmount());
    host.remove();
  });

  it("unfolds more to read beside the title, and stops the clock while it's open", () => {
    const id = toast.success("lpm updated to 0.8.8", {
      hideCountdown: true,
      fold: { label: "What's new", content: <p>Chats reopen where you left off</p> },
    });
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const render = () => act(() => root.render((sonner.custom.mock.lastCall![0] as () => ReactElement)()));
    const press = (label: string) => {
      act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
      render();
    };
    render();
    expect(host.textContent).not.toContain("Chats reopen");
    expect(host.querySelector(".toast-countdown")).toBeNull();
    expect(presented().at(-1)!.duration).toBe(5000);

    press("What's new");
    expect(host.textContent).toContain("Chats reopen");
    expect(presented().at(-1)!.duration).toBe(Infinity);

    press("Hide");
    expect(host.textContent).not.toContain("Chats reopen");
    expect(presented().at(-1)!.duration).toBe(5000);

    toast.dismiss(id);
    sonner.custom.mockClear();
    toast.remeasure(id);
    expect(sonner.custom).not.toHaveBeenCalled();
    act(() => root.unmount());
    host.remove();
  });

  it("offers the retry on a failed promise only", async () => {
    const retry = vi.fn();
    const id = toast.promise(Promise.reject(new Error("offline")), {
      loading: "Pushing web",
      success: "Pushed",
      error: (err) => `Couldn't push web: ${(err as Error).message}`,
      retry,
    });
    expect(findLiveToast(id)?.retry).toBeUndefined();

    await vi.waitFor(() => expect(findLiveToast(id)?.kind).toBe("error"));
    expect(findLiveToast(id)).toMatchObject({ title: "Couldn't push web", description: "offline", retry });
  });
});
