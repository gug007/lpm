import { describe, expect, it } from "vitest";
import { projectNames, redactConfig, redactNamed } from "./supportAttachments";

describe("support attachments", () => {
  it("takes home folder names and credentials out of log lines", () => {
    const log =
      "failed to read /Users/sam/.lpm/peer.json\ntoken=abc123 sent to https://bob:pw@example.com/x\nOPENAI_API_KEY: sk-proj-9";
    const out = redactNamed(log, []);
    expect(out).not.toContain("sam");
    expect(out).not.toContain("abc123");
    expect(out).not.toContain("bob:pw");
    expect(out).not.toContain("sk-proj-9");
    expect(out.split("\n")).toHaveLength(3);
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

  it("knows a project by its label and by the name a paired computer gives it", () => {
    const names = projectNames([
      { name: "acme-shop", label: "Acme Shop" },
      { name: "peer-a1b2c3d4-billing" },
    ]);
    expect(names).toEqual(expect.arrayContaining(["acme-shop", "Acme Shop", "billing"]));
  });

  it("takes out what a config calls its own project, one lpm doesn't know", () => {
    const config = "name: Bob's shop\nlabel: \"Acme Billing\" # shown\nparent_name: acme-core\nservices:\n  web:\n    cmd: run acme-core";
    expect(redactConfig(config, [])).toBe(
      'name: my-project\nlabel: "my-project" # shown\nparent_name: my-project\nservices:\n  web:\n    cmd: run my-project',
    );
  });

  it("leaves a service's name in a config, and reads one that's broken or empty", () => {
    const nested = "services:\n  web:\n    name: api";
    expect(redactConfig(nested, [])).toBe(nested);
    expect(redactConfig("name: acme\nservices: [unclosed\n  bad: {", [])).toBe("name: my-project\nservices: [unclosed\n  bad: {");
    expect(redactConfig("", [])).toBe("");
  });
});
