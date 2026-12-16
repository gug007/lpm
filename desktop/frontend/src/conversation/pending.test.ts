import { describe, expect, it, vi } from "vitest";
import { notePromptSent, sendWithoutScrolling, onPromptSent, sentText, settlePending, type PendingPrompt } from "./pending";
import type { ConversationItem } from "./types";

const prompt = (id: string, text = id): ConversationItem => ({ id, kind: "prompt", text });
const reply = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const sent = (text: string): PendingPrompt => ({ id: `p:${text}`, text, at: 0, queued: false });
const texts = (pending: PendingPrompt[]) => pending.map((p) => p.text);

describe("sentText", () => {
  it("keeps a typed prompt as it is, trimmed", () => {
    expect(sentText("  fix the build \n")).toBe("fix the build");
  });

  it("drops the image paths a prompt carried", () => {
    expect(sentText(["look at this ", " /tmp/shot.png ", " and fix it"])).toBe("look at this and fix it");
    expect(sentText(["see ", ' "/Users/me/My Shots/a b.png" '])).toBe("see");
  });

  it("keeps prose that only names an image", () => {
    expect(sentText(["rename logo.png to icon.png", " /tmp/a.png "])).toBe("rename logo.png to icon.png");
  });
});

describe("settlePending", () => {
  it("takes the oldest for each prompt after the newest entry seen", () => {
    const pending = [sent("one"), sent("two")];
    const items = [reply("a"), prompt("b", "1")];
    expect(texts(settlePending(pending, items, "a"))).toEqual(["two"]);
  });

  it("takes the one with the same words before the oldest", () => {
    const pending = [sent("/model"), sent("fix   it")];
    const items = [reply("a"), prompt("b", "fix it")];
    expect(texts(settlePending(pending, items, "a"))).toEqual(["/model"]);
  });

  it("counts every prompt in a list that was empty", () => {
    expect(settlePending([sent("start")], [prompt("a", "start, with images")], null)).toEqual([]);
  });

  it("goes by words alone when the list was never read", () => {
    const pending = [sent("start")];
    expect(settlePending(pending, [prompt("old", "earlier")], undefined)).toBe(pending);
    expect(settlePending(pending, [prompt("a", "start")], undefined)).toEqual([]);
  });

  it("goes by words alone when the entry seen is gone", () => {
    const pending = [sent("next")];
    expect(settlePending(pending, [prompt("x", "other")], "gone")).toBe(pending);
  });

  it("doesn't take a failed prompt for a new one with other words", () => {
    const failed = { ...sent("lost"), failed: true };
    const pending = [failed, sent("next")];
    expect(settlePending(pending, [prompt("a"), prompt("b", "next, reworded")], "a")).toEqual([failed]);
  });

  it("leaves pending prompts when only the agent wrote", () => {
    const pending = [sent("next")];
    expect(settlePending(pending, [prompt("a"), reply("b")], "a")).toBe(pending);
  });
});

describe("notePromptSent", () => {
  it("reaches only the views on that terminal, and only with words", () => {
    const here = vi.fn();
    const there = vi.fn();
    const stop = onPromptSent("t1", here);
    onPromptSent("t2", there)();
    notePromptSent("t1", "go");
    notePromptSent("t1", ["/tmp/only.png"]);
    notePromptSent("t2", "go");
    stop();
    notePromptSent("t1", "again");
    expect(here.mock.calls).toEqual([["go", false]]);
    expect(there).not.toHaveBeenCalled();
  });

  it("marks only the prompt sent without scrolling, even when its delivery fails", () => {
    const here = vi.fn();
    const stop = onPromptSent("t1", here);
    expect(sendWithoutScrolling(() => (notePromptSent("t1", "stay"), true))).toBe(true);
    notePromptSent("t1", "go");
    expect(() =>
      sendWithoutScrolling(() => {
        throw new Error("gone");
      }),
    ).toThrow("gone");
    notePromptSent("t1", "again");
    stop();
    expect(here.mock.calls).toEqual([["stay", true], ["go", false], ["again", false]]);
  });
});
