import { describe, expect, it } from "vitest";
import { limitResetIn, limitResetWords, limitTitle } from "./planLimit";

const said = Date.parse("2026-12-07T23:30:00Z");
const iso = (text: string, at = said) => {
  const reset = limitResetIn(text, at);
  return reset === null ? null : new Date(reset).toISOString();
};

describe("limitTitle", () => {
  it("names the limit", () => {
    expect(limitTitle("You've hit your session limit · resets 3pm")).toBe("Session limit reached");
    expect(limitTitle("5-hour limit reached ∙ resets 3am")).toBe("Session limit reached");
    expect(limitTitle("You've hit your weekly limit · resets 5am (Asia/Yerevan)")).toBe("Weekly limit reached");
    expect(limitTitle("You've hit your Opus limit · resets 5am")).toBe("Opus limit reached");
    expect(limitTitle("You’ve hit your usage limit. Try again later.")).toBe("Usage limit reached");
  });
});

describe("limitResetIn", () => {
  it("reads the next such time after it was said, on the clock it names", () => {
    expect(iso("resets 4am (Europe/Paris)")).toBe("2026-12-08T03:00:00.000Z");
    expect(iso("resets 12:15am (Europe/Paris)")).toBe("2026-12-08T23:15:00.000Z");
    expect(iso("resets 5am (Asia/Yerevan)")).toBe("2026-12-08T01:00:00.000Z");
    expect(iso("resets 4pm (America/New_York)", Date.parse("2026-07-01T12:00:00Z"))).toBe("2026-07-01T20:00:00.000Z");
  });

  it("reads a date, next year's too, and Codex's", () => {
    expect(iso("resets Dec 12 at 4am (Europe/Paris)")).toBe("2026-12-12T03:00:00.000Z");
    expect(iso("resets Jan 2, 5:30pm (Europe/Paris)")).toBe("2027-01-02T16:30:00.000Z");
    const local = new Date(2026, 11, 9, 18, 52).toISOString();
    expect(iso("or try again at Dec 9th, 2026 6:52 PM.")).toBe(local);
  });

  it("reads seconds since 1970, and nothing where no time is given", () => {
    expect(iso("Claude AI usage limit reached|1812345678")).toBe(new Date(1812345678000).toISOString());
    expect(iso("Opus limit reached ∙ resets Oct 9")).toBeNull();
    expect(iso("Claude AI usage limit reached")).toBeNull();
  });

  it("takes a clock it doesn't know for this computer's", () => {
    expect(iso("resets 4am (Nowhere/Land)")).toBe(iso("resets 4am"));
  });
});

describe("limitResetWords", () => {
  const now = new Date(2026, 11, 7, 13, 18).getTime();
  it("says when and in how long, and that it's over once it is", () => {
    const at = new Date(2026, 11, 7, 15, 0).getTime();
    expect(limitResetWords(at, now)).toBe("Resets at 3:00 PM, in 1h 42m.");
    expect(limitResetWords(new Date(2026, 11, 8, 4, 0).getTime(), now)).toBe("Resets tomorrow 4:00 AM, in 14h 42m.");
    expect(limitResetWords(at, at + 60_000)).toBe("The limit reset at 3:00 PM.");
  });
});
