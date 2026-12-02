// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { firstNew, markSeen, seenEntry } from "./seen";
import type { ConversationItem } from "./types";

const items: ConversationItem[] = ["a", "b", "c"].map((id) => ({ id, kind: "text", text: id }));

describe("seen", () => {
  beforeEach(() => localStorage.clear());

  it("remembers the newest entry read per tab", () => {
    markSeen("t1", "a");
    markSeen("t2", "b");
    markSeen("t1", "c");
    expect(seenEntry("t1")).toBe("c");
    expect(seenEntry("t2")).toBe("b");
    expect(seenEntry("t3")).toBeUndefined();
  });

  it("marks the first entry after the one seen, among those opened on", () => {
    expect(firstNew(items, "a", "c")).toBe("b");
    expect(firstNew(items, "c", "c")).toBeUndefined();
    expect(firstNew(items, "gone", "c")).toBeUndefined();
    expect(firstNew(items, undefined, "c")).toBeUndefined();
  });
});
