import { describe, expect, it } from "vitest";
import type { McpServerForm, McpServerList } from "../../mcpServers";
import {
  agentBlock,
  blankEntry,
  committedSecrets,
  draftInput,
  draftIssue,
  draftOf,
  isDirty,
  newDraft,
  rebased,
  savedIn,
  withPasted,
  type McpDraft,
} from "./mcpDraft";

const FORM: McpServerForm = {
  key: "project:postgres",
  name: "postgres",
  group: "project",
  private: false,
  transport: "stdio",
  command: "npx",
  args: ["-y", "pg"],
  url: "",
  env: [
    { key: "PGPASSWORD", value: null, fromShell: null, hidden: true },
    { key: "DATABASE_URL", value: null, fromShell: "DATABASE_URL", hidden: false },
    { key: "MODE", value: "dev ${X}", fromShell: null, hidden: false },
  ],
  headers: [],
  agents: ["claude", "codex"],
  base: { "claude:project:": "f1", "codex:project:": "f2" },
  json: "{}",
};

const LIST: McpServerList = {
  hasProject: true,
  unsupported: null,
  servers: [{ key: "global:context7" } as McpServerList["servers"][number]],
  errors: [],
  claudeTrusted: true,
  codexTrusted: true,
};

function stdio(patch: Partial<McpDraft> = {}): McpDraft {
  return { ...newDraft(true), name: "srv", command: "node", ...patch };
}

describe("draftInput", () => {
  it("sends a hidden value back as null, naming where it was", () => {
    const d = draftOf(FORM);
    d.env[0] = { ...d.env[0], key: "PG_PASSWORD" };
    const input = draftInput(d);
    expect(input.previous).toBe("project:postgres");
    expect(input.base).toEqual(FORM.base);
    expect(input.env).toEqual([
      { key: "PG_PASSWORD", value: null, fromShell: null, was: "PGPASSWORD" },
      { key: "DATABASE_URL", value: null, fromShell: "DATABASE_URL", was: null },
      { key: "MODE", value: "dev ${X}", fromShell: null, was: null },
    ]);
  });

  it("sends a replaced hidden value as typed", () => {
    const d = draftOf(FORM);
    d.env[0] = { ...d.env[0], value: "new" };
    expect(draftInput(d).env[0]).toEqual({ key: "PGPASSWORD", value: "new", fromShell: null, was: null });
  });

  it("sends only what the transport uses, one argument per line", () => {
    const d = stdio({ args: " -y \n\n pkg ", url: "https://x", headers: [blankEntry("A", "1")] });
    expect(draftInput(d)).toMatchObject({ args: ["-y", "pkg"], url: "", headers: [] });
    const h = stdio({ transport: "http", url: " https://x.dev/mcp ", env: [blankEntry("A", "1")] });
    expect(draftInput(h)).toMatchObject({ command: "", args: [], url: "https://x.dev/mcp", env: [] });
  });

  it("keeps private only for a project server", () => {
    expect(draftInput(stdio({ group: "global", private: true })).private).toBe(false);
  });
});

describe("isDirty", () => {
  it("is clean as loaded and dirty once changed", () => {
    const d = draftOf(FORM);
    expect(isDirty(d)).toBe(false);
    expect(isDirty({ ...d, agents: ["claude"] })).toBe(true);
    expect(isDirty(newDraft(true))).toBe(false);
    expect(isDirty({ ...newDraft(true), name: "x" })).toBe(true);
  });
});

describe("draftIssue", () => {
  it("names what's missing or wrong", () => {
    expect(draftIssue(stdio({ name: "" }), LIST)?.field).toBe("name");
    expect(draftIssue(stdio({ name: "a b" }), LIST)?.text).toMatch(/letters/);
    expect(draftIssue(stdio({ name: "context7", group: "global" }), LIST)?.text).toBe(
      "There's already a server named context7 in Global.",
    );
    expect(draftIssue(stdio({ name: "context7" }), LIST)).toBeNull();
    expect(draftIssue(stdio({ command: " " }), LIST)?.field).toBe("command");
    expect(draftIssue(stdio({ transport: "http", url: "mcp.dev" }), LIST)?.field).toBe("url");
    expect(draftIssue(stdio({ agents: [] }), LIST)?.field).toBe("agents");
  });

  it("checks names and values of variables and headers", () => {
    expect(draftIssue(stdio({ env: [blankEntry("1A", "x")] }), LIST)?.text).toBe("1A can't be a variable name.");
    expect(draftIssue(stdio({ env: [blankEntry("A", "x"), blankEntry("a", "y")] }), LIST)?.text).toBe("a is there twice.");
    expect(draftIssue(stdio({ env: [blankEntry("A", "")] }), LIST)?.text).toBe("Type a value for A.");
    expect(draftIssue(stdio({ env: [{ ...blankEntry("A", "1x"), fromShell: true }] }), { ...LIST, servers: [] })?.field).toBe("env");
    expect(draftIssue(stdio({ env: [blankEntry("", "")] }), LIST)).toBeNull();
    const h = stdio({ transport: "http", url: "https://x.dev", headers: [blankEntry("Bad Header", "1")] });
    expect(draftIssue(h, LIST)?.field).toBe("headers");
  });

  it("keeps a hidden value valid while it's left empty", () => {
    expect(draftIssue(draftOf(FORM), LIST)).toBeNull();
  });
});

describe("agentBlock", () => {
  it("blocks Codex from what it can't run", () => {
    expect(agentBlock("claude", stdio({ transport: "sse" }))).toBeNull();
    expect(agentBlock("codex", stdio({ transport: "sse" }))).toMatch(/SSE/);
    expect(agentBlock("codex", stdio({ private: true }))).toMatch(/just for you/);
    expect(agentBlock("codex", stdio({ group: "global", private: true }))).toBeNull();
    const renamed = { ...blankEntry("API_KEY", "MY_KEY"), fromShell: true };
    expect(agentBlock("codex", stdio({ env: [renamed] }))).toMatch(/API_KEY must come from \$API_KEY/);
    expect(agentBlock("codex", stdio({ env: [{ ...renamed, value: "API_KEY" }] }))).toBeNull();
    expect(draftIssue(stdio({ transport: "sse", url: "https://x.dev/sse" }), LIST)?.field).toBe("agents");
  });
});

describe("committedSecrets", () => {
  it("lists secret-looking values typed into a project's files", () => {
    const d = stdio({
      env: [
        blankEntry("API_KEY", "abc"),
        blankEntry("MODE", "dev"),
        blankEntry("BLOB", "x".repeat(24)),
        { ...blankEntry("TOKEN", "TOKEN"), fromShell: true },
        blankEntry("AUTH", "${AUTH}"),
      ],
    });
    expect(committedSecrets(d)).toEqual(["API_KEY", "BLOB"]);
    expect(committedSecrets({ ...d, private: true })).toEqual([]);
    expect(committedSecrets({ ...d, group: "global" })).toEqual([]);
  });

  it("leaves a kept value alone", () => {
    expect(committedSecrets(draftOf(FORM))).toEqual([]);
  });
});

describe("withPasted", () => {
  it("fills the form and turns ${VAR} into a shell variable", () => {
    const d = withPasted(newDraft(true), {
      name: "my.server",
      transport: "sse",
      command: "",
      args: [],
      url: "https://a.dev/sse",
      env: [],
      headers: [{ key: "Authorization", value: "${TOKEN}" }],
      others: 0,
    });
    expect(d).toMatchObject({ name: "my-server", transport: "sse", url: "https://a.dev/sse", agents: ["claude"] });
    expect(d.headers[0]).toMatchObject({ key: "Authorization", fromShell: true, value: "TOKEN" });
  });

  it("keeps a name already typed", () => {
    const d = withPasted(stdio({ name: "mine" }), { name: "theirs", transport: "stdio", command: "x", args: ["y"], url: "", env: [], headers: [], others: 0 });
    expect(d).toMatchObject({ name: "mine", command: "x", args: "y" });
  });
});

describe("rebased", () => {
  it("keeps the edit over the server as it is now, and saves against that", () => {
    const edit = { ...draftOf(FORM), command: "node" };
    const now = { ...FORM, command: "bunx", base: { "claude:project:": "f9" } };
    const next = rebased(edit, now);
    expect(next.command).toBe("node");
    expect(isDirty(next)).toBe(true);
    expect(draftInput(next)).toMatchObject({ previous: FORM.key, base: now.base });
    expect(draftInput(next).env[0]).toMatchObject({ key: "PGPASSWORD", value: null, was: "PGPASSWORD" });
  });

  it("asks for a kept value again once it isn't written there any more", () => {
    const without = rebased(draftOf(FORM), { ...FORM, env: FORM.env.slice(1) });
    expect(without.env[0]).toMatchObject({ key: "PGPASSWORD", hidden: false, was: null });
    expect(draftIssue(without, LIST)?.text).toContain("PGPASSWORD");
    const gone = rebased(draftOf(FORM), null);
    expect(draftInput(gone).previous).toBeNull();
    expect(draftIssue(gone, LIST)?.text).toContain("PGPASSWORD");
  });
});

describe("savedIn", () => {
  it("names the files a save writes", () => {
    expect(savedIn(stdio())).toBe("Saved in .mcp.json and .codex/config.toml");
    expect(savedIn(stdio({ group: "global", agents: ["codex"] }))).toBe("Saved in ~/.codex/config.toml");
    expect(savedIn(stdio({ private: true, agents: ["claude"] }))).toBe("Saved in ~/.claude.json (this folder)");
  });
});
