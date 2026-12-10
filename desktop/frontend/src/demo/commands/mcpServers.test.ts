import { beforeAll, describe, expect, it } from "vitest";
import type { McpServerForm, McpServerInput, McpServerList } from "../../mcpServers";
import type { Seed } from "../seed/types";
import { mcpServerCommands as commands } from "./mcpServers";
import { loadSeed, projects } from "./state";

const project = "demo-mcp";
const call = <T>(name: string, args: Record<string, unknown>) => commands[name]({ project, ...args }) as T;
const list = () => call<McpServerList>("list_mcp_servers", {});
const row = (key: string) => list().servers.find((r) => r.key === key)!;

describe("demo MCP servers", () => {
  beforeAll(() => {
    loadSeed({ projects: [], folders: [] } as unknown as Seed);
    projects.set(project, { root: "/tmp/demo-mcp" } as never);
  });

  it("lists this project's servers before the global ones, keys only", () => {
    const l = list();
    expect(l.hasProject).toBe(true);
    expect(l.servers.map((r) => r.key)).toEqual(["project:postgres", "global:context7", "global:figma", "global:playwright"]);
    expect(row("project:postgres").envKeys).toEqual(["PGUSER", "PGPASSWORD"]);
    expect(JSON.stringify(l)).not.toContain("demo-password-not-real");
  });

  it("masks a written value in the form and its JSON, and keeps it on a save", () => {
    const form = call<McpServerForm>("get_mcp_server", { key: "project:postgres" });
    expect(form.env.find((e) => e.key === "PGPASSWORD")).toEqual({ key: "PGPASSWORD", value: null, fromShell: null, hidden: true });
    expect(form.json).not.toContain("demo-password-not-real");
    const input: McpServerInput = {
      name: "postgres",
      previous: form.key,
      group: "project",
      private: false,
      transport: "stdio",
      command: form.command,
      args: [...form.args, "--read-only"],
      url: "",
      env: form.env.map((e) => ({ key: e.key, value: e.value, fromShell: e.fromShell, was: e.hidden ? e.key : null })),
      headers: [],
      agents: ["claude"],
      base: form.base,
    };
    call("save_mcp_server", { server: input });
    expect(row("project:postgres").detail).toContain("--read-only");
    expect(() => call("save_mcp_server", { server: input })).toThrow("modified");
  });

  it("switches Claude Code here and Codex everywhere", () => {
    call("set_mcp_server_enabled", { key: "global:context7", on: false, agent: null });
    expect(row("global:context7").agents).toMatchObject([
      { agent: "claude", on: false, everywhere: false },
      { agent: "codex", on: true, everywhere: true },
    ]);
    call("set_mcp_server_enabled", { key: "global:context7", on: false, agent: "codex" });
    expect(row("global:context7").agents[1].on).toBe(false);
    const playwright = row("global:playwright");
    expect(playwright).toMatchObject({ everywhere: true, switchable: true });
    call("set_mcp_server_enabled", { key: "global:playwright", on: false, agent: null });
    expect(row("global:playwright").on).toBe(false);
  });

  it("removes a server", () => {
    call("remove_mcp_server", { key: "global:figma", base: {} });
    expect(list().servers.some((r) => r.key === "global:figma")).toBe(false);
  });
});
