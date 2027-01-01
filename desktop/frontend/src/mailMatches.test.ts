import { describe, expect, it } from "vitest";
import { mailDay, matchesText, uncheckedText } from "./mailMatches";

describe("the emails an automation's search finds", () => {
  it("says how many match", () => {
    expect(matchesText(3)).toBe("3 emails in the last 30 days match");
    expect(matchesText(1)).toBe("1 email in the last 30 days matches");
    expect(matchesText(0)).toBeNull();
  });

  it("names the day each came", () => {
    const now = new Date(2026, 11, 31, 9);
    const at = (day: number) => new Date(2026, 11, day, 18).getTime();
    expect(mailDay(at(30), now)).toBe("Yesterday");
    expect(mailDay(at(9), now)).toBe("Dec 9");
    expect(mailDay(new Date(2026, 11, 31, 8).getTime(), now)).toBe("Today");
  });

  it("names the accounts that couldn't be searched", () => {
    expect(uncheckedText({ count: 1, emails: [], unchecked: ["Work", "Support"] })).toBe("Couldn't check Work, Support");
    expect(uncheckedText({ count: 1, emails: [], unchecked: [] })).toBeNull();
  });
});
