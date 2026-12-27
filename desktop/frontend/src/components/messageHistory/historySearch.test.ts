import { describe, expect, it } from "vitest";
import { matchesSearch, searchParts, searchTerms } from "./historySearch";

const marked = (text: string, search: string) =>
  searchParts(text, search).map((p) => (p.match ? `<${p.text}>` : p.text)).join("");

describe("searchTerms", () => {
  it("takes each word, and a quoted phrase as one, as the history query does", () => {
    expect(searchTerms("  webhook  retry ")).toEqual(["webhook", "retry"]);
    expect(searchTerms('fix "the pricing page" web')).toEqual(["fix", "the pricing page", "web"]);
    expect(searchTerms("“the pricing page”")).toEqual(["the pricing page"]);
    expect(searchTerms('"still typing it')).toEqual(["still typing it"]);
    expect(searchTerms('a 5" screen')).toEqual(["a", '5"', "screen"]);
    expect(searchTerms(' " "" ')).toEqual([]);
  });
});

describe("searchParts", () => {
  it("marks every word found, wherever it is", () => {
    expect(marked("Retry the webhook, check its signature", "signature retry")).toBe(
      "<Retry> the webhook, check its <signature>",
    );
  });

  it("marks words that overlap once", () => {
    expect(marked("the webhooks page", "webhook hooks")).toBe("the <webhooks> page");
  });

  it("marks a quoted phrase only as it is", () => {
    expect(marked("the pricing of the pricing page", '"pricing page"')).toBe("the pricing of the <pricing page>");
  });

  it("tells capitals apart only outside A–Z", () => {
    expect(marked("ÉTÉ", "été")).toBe("ÉTÉ");
    expect(marked("İ pricing", "PRICING")).toBe("İ <pricing>");
  });

  it("marks nothing for an empty search", () => {
    expect(marked("anything", "  ")).toBe("anything");
  });
});

describe("matchesSearch", () => {
  it("finds the words in any order, across the fields", () => {
    expect(matchesSearch("codex signature", "Check the signature", "Codex")).toBe(true);
    expect(matchesSearch("codex retry", "Check the signature", "Codex")).toBe(false);
  });
});
