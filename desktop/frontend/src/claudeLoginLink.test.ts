import { describe, expect, it } from "vitest";
import { claudeLoginLink } from "./claudeLoginLink";

const LINK = "https://claude.com/cai/oauth/authorize?code=true&client_id=9d1c&code_challenge=abc&state=xyz";

describe("claudeLoginLink", () => {
  it("reads the link out of colored output", () => {
    expect(claudeLoginLink(`If the browser didn't open, visit: \x1b[36m${LINK}\x1b[39m\r\n`)).toBe(LINK);
  });

  it("waits until the whole link has arrived", () => {
    expect(claudeLoginLink(`visit: ${LINK}`)).toBeNull();
    expect(claudeLoginLink("nothing yet\r\n")).toBeNull();
  });

  it("leaves out a link a line break cut short", () => {
    expect(claudeLoginLink(`${LINK.slice(0, 60)}\r\n${LINK.slice(60)}\r\n`)).toBeNull();
  });

  it("takes the latest, and only from Claude's own sites", () => {
    const later = LINK.replace("xyz", "later");
    expect(claudeLoginLink(`${LINK}\r\n${later}\r\n`)).toBe(later);
    expect(claudeLoginLink(`${LINK.replace("claude.com", "claude.com.example.net")}\r\n`)).toBeNull();
  });
});
