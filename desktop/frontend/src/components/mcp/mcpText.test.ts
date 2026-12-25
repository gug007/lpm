import { describe, expect, it } from "vitest";
import type { McpAgent, McpServerRow, McpSource } from "../../mcpServers";
import { removeBody, removeTitle, serverFiles, switchedText } from "./mcpText";

const source = (agent: McpAgent, scope: McpSource["scope"], path: string, account = ""): McpSource =>
  ({ id: `${agent}:${scope}:${account}`, agent, scope, account, path, on: true, fingerprint: "f" }) as McpSource;

const CLAUDE = source("claude", "user", "/Users/sam/.claude.json", "default");
const CODEX = source("codex", "user", "/Users/sam/.codex/config.toml");

const server = (over: Partial<McpServerRow>): McpServerRow =>
  ({ key: "global:context7", name: "context7", group: "global", sources: [CLAUDE, CODEX], agents: [], everywhere: false, ...over }) as McpServerRow;

describe("removing a server", () => {
  it("names the files it's in, from the home folder, each once", () => {
    const work = source("claude", "user", "/Users/sam/.claude-work/.claude.json", "work");
    expect(serverFiles(server({}))).toBe("~/.claude.json and ~/.codex/config.toml");
    expect(serverFiles(server({ sources: [CLAUDE, work, CODEX, CODEX] }))).toBe(
      "~/.claude.json, ~/.claude-work/.claude.json, and ~/.codex/config.toml",
    );
    expect(serverFiles(server({ sources: [source("claude", "user", "C:\\Users\\Sam\\.claude.json")] }))).toBe("~\\.claude.json");
  });

  it("says a global one goes from every project, and on which computer", () => {
    expect(removeTitle(server({}), null)).toBe("Remove context7 from every project?");
    expect(removeTitle(server({}), "Studio")).toBe("Remove context7 from every project on Studio?");
    const far = server({ sources: [source("claude", "user", "/@peer-a1b2c3d4/Users/sam/.claude.json", "default")] });
    expect(removeBody(far, "Studio")).toBe(
      "It's taken out of ~/.claude.json on Studio, with any keys written there. Agents already running keep it until they restart.",
    );
  });

  it("keeps a project's own short, by the files in its folder", () => {
    const own = server({
      group: "project",
      sources: [source("claude", "project", "/w/app/.mcp.json"), source("codex", "project", "/w/app/.codex/config.toml")],
    });
    expect(removeTitle(own, null)).toBe("Remove context7?");
    expect(serverFiles(own)).toBe(".mcp.json and .codex/config.toml");
  });
});

describe("what a row's switch did", () => {
  const agent = (id: McpAgent, on: boolean, everywhere: boolean) => ({ agent: id, on, everywhere, scope: "user" as const });

  it("names the agent that still runs it, and offers to turn it off there", () => {
    const row = server({ agents: [agent("claude", false, false), agent("codex", true, true)] });
    const said = switchedText(row, false, null);
    expect(said.title).toBe("context7 is off in Claude Code here.");
    expect(said.description).toBe("Codex still uses it in every project. Restart agents to pick it up.");
    expect(said.still.map((a) => a.agent)).toEqual(["codex"]);
    expect(switchedText(row, false, "Studio").description).toContain("in every project on Studio.");
  });

  it("stays as it was when nothing else uses it", () => {
    const off = server({ agents: [agent("claude", false, false), agent("codex", false, true)] });
    expect(switchedText(off, false, null)).toEqual({
      title: "context7 is off in this project. Restart agents to pick it up.",
      still: [],
    });
    const everywhere = server({ everywhere: true, agents: [agent("codex", false, true)] });
    expect(switchedText(everywhere, false, null).title).toContain("off in every project");
  });

  it("offers nothing when it was switched on", () => {
    const on = server({ agents: [agent("claude", true, false), agent("codex", true, true)] });
    expect(switchedText(on, true, null).still).toEqual([]);
  });
});
