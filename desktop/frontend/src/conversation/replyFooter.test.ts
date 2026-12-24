import { describe, expect, it } from "vitest";
import {
  footerWaits,
  normalizeReplyFooter,
  replyFooterOf,
  withReplyFooterItem,
  withReplyFooterShow,
} from "./replyFooter";

describe("replyFooterOf", () => {
  it("shows every button and detail but pin, tokens and cost, always, by default", () => {
    const { shown, show } = replyFooterOf(undefined);
    expect(shown).toEqual({
      copy: true,
      read: true,
      video: true,
      quote: true,
      fork: true,
      pin: false,
      worked: true,
      files: true,
      model: true,
      effort: true,
      tokens: false,
      cost: false,
      time: true,
    });
    expect(show).toBe("always");
  });

  it("takes the saved choices over the defaults", () => {
    const { shown, show } = replyFooterOf({ items: { copy: false, cost: true }, show: "hover" });
    expect(shown.copy).toBe(false);
    expect(shown.cost).toBe(true);
    expect(shown.tokens).toBe(false);
    expect(show).toBe("hover");
  });
});

describe("normalizeReplyFooter", () => {
  it("keeps only known items that differ from their default", () => {
    expect(
      normalizeReplyFooter({ items: { copy: true, tokens: true, time: false, share: false, model: "no" }, show: "latest" }),
    ).toEqual({ items: { tokens: true, time: false }, show: "latest" });
  });

  it("is undefined when nothing differs or the value is junk", () => {
    expect(normalizeReplyFooter({ items: { copy: true, cost: false }, show: "always" })).toBeUndefined();
    expect(normalizeReplyFooter({ show: "sometimes" })).toBeUndefined();
    expect(normalizeReplyFooter("hover")).toBeUndefined();
    expect(normalizeReplyFooter(null)).toBeUndefined();
  });
});

describe("withReplyFooterItem and withReplyFooterShow", () => {
  it("drops a choice turned back to its default", () => {
    const off = withReplyFooterItem(undefined, "model", false);
    expect(off).toEqual({ items: { model: false } });
    expect(withReplyFooterItem(off, "model", true)).toBeUndefined();
  });

  it("keeps the items when the show changes", () => {
    expect(withReplyFooterShow({ items: { cost: true } }, "hover")).toEqual({ items: { cost: true }, show: "hover" });
    expect(withReplyFooterShow({ show: "hover" }, "always")).toBeUndefined();
  });
});

describe("footerWaits", () => {
  it("waits on hover, and under Latest reply for all but the newest", () => {
    expect(footerWaits("always", false)).toBe(false);
    expect(footerWaits("hover", true)).toBe(true);
    expect(footerWaits("latest", true)).toBe(false);
    expect(footerWaits("latest", false)).toBe(true);
  });
});
