import { describe, expect, it } from "vitest";
import { keptBefore } from "./keptEntries";
import type { ConversationItem } from "./types";

const text = (id: string, v?: string): ConversationItem => ({ id, kind: "text", text: id, ...(v && { v }) });

describe("keptBefore", () => {
  const items = [text("a", "va"), text("b", "vb"), text("c", "vc")];

  it("names the entries before the watch's own", () => {
    expect(keptBefore(items, "c")).toEqual({ from: "a", before: "c", marks: ["va", "vb"] });
  });

  it("has nothing to say when the watch has them all, or its list isn't this one", () => {
    expect(keptBefore(items, "a")).toBeUndefined();
    expect(keptBefore(items, "gone")).toBeUndefined();
    expect(keptBefore(items, undefined)).toBeUndefined();
    expect(keptBefore([], "a")).toBeUndefined();
  });

  it("says nothing to a host that marks no entries", () => {
    expect(keptBefore([text("a"), text("b")], "b")).toBeUndefined();
  });
});
