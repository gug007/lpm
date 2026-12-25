// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ open: vi.fn(), copy: vi.fn() }));

vi.mock("../../bridge/commands", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  GetVersion: () => Promise.resolve("0.7.32"),
  GetPlatform: () => Promise.resolve("darwin/arm64"),
  SetClipboardText: bridge.copy,
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: bridge.open,
  EventsOn: () => () => {},
  EventsEmit: vi.fn(),
}));

import { FeedbackModal } from "./FeedbackModal";
import { useAppStore } from "../store/app";
import { clearSupportDraft, editSupportDraft, useSupportDraft } from "../support/supportDraft";
import { LESSONS, MAKER_LINKEDIN_URL, MAKER_X_URL, lessonDate, lessonUrl } from "../lessons";
import { TUTORIAL_PLAYLIST_URL } from "../sidebarNav";
import { TELL_FRIEND_POST, TELL_FRIEND_URL } from "../tellFriend";

let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  bridge.open.mockClear();
  bridge.copy.mockReset().mockResolvedValue(undefined);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAppStore.setState({ feedbackOpen: true });
  await act(async () => root.render(<FeedbackModal />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  useAppStore.setState({ feedbackOpen: false });
});

const box = () => document.querySelector<HTMLTextAreaElement>("#feedback-text");
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === name || b.getAttribute("aria-label") === name,
  );
const chip = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find(
    (b) => b.textContent === name,
  )!;
const pressed = () =>
  [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed='true']")].map(
    (b) => b.textContent,
  );
const submit = () => document.querySelector<HTMLButtonElement>("button[type='submit']");
const page = () => document.body.textContent ?? "";

function type(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(box()!, value);
    box()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function send(value: string) {
  type(value);
  act(() => button("Send")!.click());
}

const commandEnter = (target: Element) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, bubbles: true }));
  });

describe("FeedbackModal", () => {
  it("opens on the greeting and an empty message box, with nothing to post yet", () => {
    expect(page()).toContain("Hi! What's on your mind?");
    expect(box()!.value).toBe("");
    expect(button("Send")!.disabled).toBe(true);
    expect(submit()).toBeNull();
    expect(button("Start over")).toBeUndefined();
  });

  it("says most bugs are fixed within a day in the header", () => {
    expect(document.querySelector("header")?.textContent).toContain(
      "Most bugs are fixed within a day",
    );
  });

  it("answers a sent message with what it reads as and the post it opens", () => {
    send("The terminal crashes when I paste a long line. It happens every time.");
    expect(box()).toBeNull();
    expect(page()).toContain("The terminal crashes when I paste a long line. It happens every time.");
    expect(page()).toContain("Sounds like a bug. Most bugs are fixed within a day.");
    expect(page()).toContain("Opens as a GitHub issue");
    expect(page()).toContain("Your whole message, plus lpm 0.7.32 · darwin/arm64");
    expect(pressed()).toEqual(["Bug"]);
    expect(submit()!.textContent).toBe("Open GitHub issue");
    expect(bridge.open).not.toHaveBeenCalled();
  });

  it("sends the message on ⌘Enter, then opens it on GitHub on the next", () => {
    type("Pin a project to the top. I switch between twelve projects.");
    commandEnter(box()!);
    expect(bridge.open).not.toHaveBeenCalled();
    expect(page()).toContain("Sounds like an idea.");

    commandEnter(submit()!);
    expect(bridge.open).toHaveBeenCalledTimes(1);
    const url = new URL(bridge.open.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/gug007/lpm/discussions/new");
    expect(url.searchParams.get("category")).toBe("ideas");
    expect(url.searchParams.get("title")).toBe("Pin a project to the top");
    expect(url.searchParams.get("body")).toBe(
      "Pin a project to the top. I switch between twelve projects.\n\n---\nlpm 0.7.32 · darwin/arm64",
    );
    expect(page()).toContain("It's open on GitHub in your browser. Thank you!");
    expect(useAppStore.getState().feedbackOpen).toBe(true);
  });

  it("says where each type goes, and keeps the one picked", () => {
    send("The terminal crashes when I paste a long line");
    const hint = () => button("Edit message")!.parentElement!.textContent;
    expect(hint()).toContain("Bugs open a GitHub issue");

    act(() => chip("Idea").click());
    expect(page()).toContain("An idea, then.");
    expect(page()).toContain("Opens as a GitHub discussion in Ideas");
    expect(hint()).toContain("Ideas start a GitHub discussion");
    expect(submit()!.textContent).toBe("Start GitHub discussion");

    act(() => chip("Question").click());
    expect(page()).toContain("A question, then.");
    expect(hint()).toContain("Questions start a Q&A discussion");

    act(() => button("Edit message")!.click());
    type("The terminal crashes when I paste a long line. Could it warn first?");
    act(() => button("Send")!.click());
    expect(pressed()).toEqual(["Question"]);
  });

  it("files a bug as a labelled issue and a question in Q&A", () => {
    send("The terminal crashes when I paste a long line");
    act(() => submit()!.click());
    const issue = new URL(bridge.open.mock.calls[0][0] as string);
    expect(issue.pathname).toBe("/gug007/lpm/issues/new");
    expect(issue.searchParams.get("labels")).toBe("bug");

    act(() => button("Start over")!.click());
    send("How do I run two agents on one project?");
    act(() => submit()!.click());
    const question = new URL(bridge.open.mock.calls[1][0] as string);
    expect(question.pathname).toBe("/gug007/lpm/discussions/new");
    expect(question.searchParams.get("category")).toBe("q-a");
  });

  it("goes back to the message with Edit message, and clears it all with Start over", () => {
    send("The terminal crashes when I paste a long line");
    act(() => button("Edit message")!.click());
    expect(box()!.value).toBe("The terminal crashes when I paste a long line");
    expect(page()).not.toContain("Sounds like a bug.");

    act(() => button("Start over")!.click());
    expect(box()!.value).toBe("");
    expect(button("Start over")).toBeUndefined();
  });

  it("starts fresh each time it opens", () => {
    send("The terminal crashes when I paste a long line");
    act(() => useAppStore.setState({ feedbackOpen: false }));
    act(() => useAppStore.setState({ feedbackOpen: true }));
    expect(box()!.value).toBe("");
    expect(page()).not.toContain("Sounds like a bug.");
  });

  describe("with the support window's unsent words", () => {
    const draft = () => useSupportDraft.getState().value.text;
    const reopen = (seed: string) => {
      act(() => useAppStore.setState({ feedbackOpen: false }));
      act(() => useAppStore.setState({ feedbackOpen: true, feedbackSeed: seed }));
    };

    beforeEach(() => {
      editSupportDraft({ ...useSupportDraft.getState().value, text: "The terminal goes blank" });
    });
    afterEach(clearSupportDraft);

    it("writes edits back, and drops them once they're on GitHub", () => {
      reopen("The terminal goes blank");
      send("The terminal goes blank when I drag a tab");
      expect(draft()).toBe("The terminal goes blank when I drag a tab");
      act(() => submit()!.click());
      expect(bridge.open).toHaveBeenCalledTimes(1);
      expect(draft()).toBe("");
    });

    it("clears them with Start over", () => {
      reopen("The terminal goes blank");
      act(() => button("Start over")!.click());
      expect(draft()).toBe("");
    });

    it("leaves them alone when opened with something else", () => {
      reopen("");
      send("Pin a project to the top");
      act(() => submit()!.click());
      expect(draft()).toBe("The terminal goes blank");
    });
  });

  it("offers the newest lessons and opens one on YouTube", () => {
    const lessons = [...document.querySelectorAll<HTMLButtonElement>("ul[aria-label='Lessons'] button")];
    expect(lessons.map((b) => b.textContent)).toEqual(LESSONS.slice(0, 3).map((l) => l.title));
    expect(lessons[0].title).toBe(`${LESSONS[0].title} · ${lessonDate(LESSONS[0].published)}`);

    act(() => lessons[0].click());
    act(() => button("All lessons on YouTube")!.click());
    expect(bridge.open.mock.calls.map((call) => call[0])).toEqual([
      lessonUrl(LESSONS[0].id),
      TUTORIAL_PLAYLIST_URL,
    ]);
    expect(useAppStore.getState().feedbackOpen).toBe(true);
  });

  it("opens the maker's X and LinkedIn from the reply", () => {
    send("The terminal crashes when I paste a long line");
    act(() => button("lpm's maker on X")!.click());
    act(() => button("lpm's maker on LinkedIn")!.click());
    expect(bridge.open.mock.calls.map((call) => call[0])).toEqual([MAKER_X_URL, MAKER_LINKEDIN_URL]);
  });

  describe("Tell a friend", () => {
    const buttons = () => [
      ...document.querySelectorAll<HTMLButtonElement>(
        "[aria-label='Tell a friend about lpm'] button",
      ),
    ];

    beforeEach(() => send("The terminal crashes when I paste a long line"));

    it("copies the link, says so, and keeps the message", async () => {
      const copy = buttons()[0];
      expect(copy.textContent).toBe("Copy link");
      await act(async () => copy.click());
      expect(bridge.copy).toHaveBeenCalledWith(TELL_FRIEND_URL);
      expect(copy.textContent).toBe("Copied");
      expect(bridge.open).not.toHaveBeenCalled();
      expect(page()).toContain("The terminal crashes when I paste a long line");
      expect(useAppStore.getState().feedbackOpen).toBe(true);
    });

    it("doesn't say Copied when the copy failed", async () => {
      bridge.copy.mockRejectedValue(new Error("no clipboard"));
      await act(async () => buttons()[0].click());
      expect(buttons()[0].textContent).toBe("Copy link");
    });

    it("opens a post on X and LinkedIn with the link in it", () => {
      const [, x, linkedin] = buttons();
      act(() => x.click());
      act(() => linkedin.click());
      const posts = bridge.open.mock.calls.map((call) => new URL(call[0] as string));
      expect(posts.map((url) => url.hostname)).toEqual(["x.com", "www.linkedin.com"]);
      expect(TELL_FRIEND_POST).toContain(TELL_FRIEND_URL);
      for (const post of posts) expect(post.searchParams.get("text")).toBe(TELL_FRIEND_POST);
      expect(useAppStore.getState().feedbackOpen).toBe(true);
    });
  });
});

describe("lessonDate", () => {
  it("shows the calendar day it was published", () => {
    expect(lessonDate("2026-10-21")).toBe("Oct 21");
    expect(lessonDate("2026-01-01")).toBe("Jan 1");
  });
});
