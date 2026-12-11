import { describe, expect, it } from "vitest";
import { failureOf, noticeKind, stoppedAfter } from "./notices";
import type { ConversationItem, NoticeItem } from "./types";

const notice = (id: string, text: string, at?: number, kind?: NoticeItem["notice"]): NoticeItem => ({
  id, kind: "notice", text, at, notice: kind,
});

describe("notices", () => {
  it("reads a notice's kind, from its words where the host doesn't say", () => {
    expect(noticeKind(notice("a", "API Error: 529", undefined, "error"))).toBe("error");
    expect(noticeKind(notice("b", "Interrupted"))).toBe("interrupted");
    expect(noticeKind(notice("c", "Something else"))).toBeUndefined();
  });

  it("times a stopped turn from its prompt", () => {
    const items: ConversationItem[] = [
      { id: "p", kind: "prompt", text: "p", at: 1_000 },
      notice("n", "Interrupted", 65_000, "interrupted"),
      notice("e", "API Error", 70_000, "error"),
    ];
    expect([...stoppedAfter(items)]).toEqual([["n", 64]]);
  });

  it("finds what the last turn failed with, not an earlier one", () => {
    const prompt: ConversationItem = { id: "p", kind: "prompt", text: "Add tests" };
    const error = notice("e", "API Error: overloaded", undefined, "error");
    expect(failureOf([prompt, error])).toBe(error);
    expect(failureOf([prompt, error, { ...prompt, id: "p2" }])).toBeNull();
  });
});
