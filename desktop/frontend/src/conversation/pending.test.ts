import { describe, expect, it, vi } from "vitest";
import {
  notePromptSent,
  onPromptSent,
  picturesOf,
  promptToEdit,
  sendWhenDue,
  sendWithoutScrolling,
  sentPrompt,
  sentText,
  settlePending,
  type PendingPrompt,
} from "./pending";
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

describe("a prompt that carried pictures", () => {
  const parts = ["put ", ' "/tmp/My Shots/a.png" ', " over ", " /tmp/b.png "];
  const pending: PendingPrompt = { ...sent("x"), ...sentPrompt(parts) };

  it("keeps them beside its words", () => {
    expect(pending).toMatchObject({ text: "put over", parts });
    expect(picturesOf(pending)).toEqual(["/tmp/My Shots/a.png", "/tmp/b.png"]);
    expect(picturesOf(sent("no picture"))).toEqual([]);
  });

  it("goes back to the composer with each where it was", () => {
    expect(promptToEdit(pending)).toEqual({
      text: "put [Image #1] over [Image #2]",
      images: { "1": "/tmp/My Shots/a.png", "2": "/tmp/b.png" },
    });
    expect(promptToEdit(sent("no picture"))).toEqual({ text: "no picture", images: {} });
  });

  it("settles with no words at all", () => {
    const only = { ...sent("x"), ...sentPrompt([" /tmp/b.png "]) };
    expect(settlePending([only], [reply("a"), prompt("b", "")], "a")).toEqual([]);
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

  it("knows a long one by its start, all the list has of it", () => {
    const long = sent("Count the log: 10:00 saved, 10:01 the end");
    const item = { ...prompt("a", "Count the log: 10:00 …"), cut: true } as ConversationItem;
    expect(settlePending([long], [item], undefined)).toEqual([]);
    expect(settlePending([sent("Count the shops")], [item], undefined)).toHaveLength(1);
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

  it("keeps a failed prompt when another lands and nothing else is on its way", () => {
    const pending = [{ ...sent("lost words"), failed: true }];
    expect(settlePending(pending, [prompt("a"), prompt("b", "typed somewhere else")], "a")).toBe(pending);
    expect(settlePending(pending, [prompt("a"), prompt("b", "lost words")], "a")).toEqual([]);
  });

  it("takes the one on its way before one that failed with the same words", () => {
    const failed = { ...sent("again"), id: "failed", failed: true };
    expect(settlePending([failed, sent("again")], [prompt("a"), prompt("b", "again")], "a")).toEqual([failed]);
  });

  it("knows a shell command however its mark is spaced", () => {
    expect(settlePending([sent("!npm test")], [prompt("a", "! npm test")], undefined)).toEqual([]);
  });

  it("takes no prompt for one from before it was sent, by its words or in order", () => {
    const pending = [sent("one"), { ...sent("again"), after: "c" }];
    const items = [reply("a"), prompt("b", "again"), prompt("c", "other words")];
    expect(texts(settlePending(pending, items, "a"))).toEqual(["again"]);
    expect(settlePending(pending, [...items, prompt("d", "again")], "a")).toEqual([]);
  });

  it("goes in order from where the list was as the oldest was sent, once the entry seen is gone", () => {
    const pending = [{ ...sent("next"), after: "b" }];
    expect(settlePending(pending, [prompt("a"), reply("b"), prompt("c", "next, reworded")], "gone")).toEqual([]);
  });

  it("leaves pending prompts when only the agent wrote", () => {
    const pending = [sent("next")];
    expect(settlePending(pending, [prompt("a"), reply("b")], "a")).toBe(pending);
  });
});

describe("notePromptSent", () => {
  it("reaches only the views on that terminal, with something to show", () => {
    const here = vi.fn();
    const there = vi.fn();
    const stop = onPromptSent("t1", here);
    onPromptSent("t2", there)();
    notePromptSent("t1", "go");
    notePromptSent("t1", ["/tmp/only.png"]);
    notePromptSent("t1", "  ");
    notePromptSent("t2", "go");
    stop();
    notePromptSent("t1", "again");
    expect(here.mock.calls).toEqual([
      [{ text: "go" }, false],
      [{ text: "", parts: ["/tmp/only.png"] }, false],
    ]);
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
    expect(here.mock.calls).toEqual([[{ text: "stay" }, true], [{ text: "go" }, false], [{ text: "again" }, false]]);
  });

  it("marks one that waited for its time, and none after it", () => {
    const here = vi.fn();
    const stop = onPromptSent("t1", here);
    sendWhenDue(() => notePromptSent("t1", "queued"));
    notePromptSent("t1", "go");
    stop();
    expect(here.mock.calls).toEqual([[{ text: "queued", later: true }, false], [{ text: "go" }, false]]);
  });
});
