import { describe, expect, it } from "vitest";
import { missingWords, partText } from "./cutPart";

describe("cut parts", () => {
  it("reads without the mark where it was cut", () => {
    expect(partText({ text: "…\nb\nc…", earlier: 4 })).toBe("b\nc…");
    expect(partText({ text: "…tail", earlier: 4 })).toBe("tail");
    expect(partText({ text: "+a\n+b\n…", later: 4 })).toBe("+a\n+b");
    expect(partText({ text: "…whole…" })).toBe("…whole…");
  });

  it("says how much is missing, and where from", () => {
    expect(missingWords({ earlier: 28900 })).toBe("28,900 earlier characters aren't shown");
    expect(missingWords({ later: 1 })).toBe("1 more character isn't shown");
    expect(missingWords({})).toBeNull();
  });
});
