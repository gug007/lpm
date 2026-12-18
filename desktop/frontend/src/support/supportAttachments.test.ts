import { describe, expect, it } from "vitest";
import { lineCount, redactLines, redactNamed } from "./supportAttachments";

describe("support attachments", () => {
  it("takes home folder names and credentials out of log lines", () => {
    const log = "failed to read /Users/sam/.lpm/peer.json\ntoken=abc123 sent to https://bob:pw@example.com/x";
    const out = redactLines(log);
    expect(out).not.toContain("sam");
    expect(out).not.toContain("abc123");
    expect(out).not.toContain("bob:pw");
    expect(lineCount(out)).toBe(2);
  });

  it("takes the project's names and paths out of its config", () => {
    const config = [
      "name: acme-shop",
      "root: /Users/sam/Projects/acme-shop",
      "services:",
      "  web:",
      "    cmd: npm run dev -- --title Acme-Shop",
      "    env:",
      "      DATABASE_URL: postgres://admin:hunter2@localhost/acme-shop-db",
    ].join("\n");
    const out = redactNamed(config, ["acme-shop", "Acme Shop", "x"]);
    expect(out).toContain("name: my-project");
    expect(out).toContain("--title my-project");
    expect(out).not.toMatch(/acme/i);
    expect(out).not.toContain("sam");
    expect(out).not.toContain("hunter2");
  });

  it("counts no lines in an empty log", () => {
    expect(lineCount("  \n")).toBe(0);
  });
});
