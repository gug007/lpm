import { describe, expect, it } from "vitest";
import type { McpAgent, McpServerRow, McpSource } from "../../mcpServers";
import { blockedText, notFound, removeBody, removeTitle, restartOffer, serverFiles, switchedText } from "./mcpText";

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
    expect(said.description).toBe("Codex still uses it in every project.");
    expect(said.still.map((a) => a.agent)).toEqual(["codex"]);
    expect(switchedText(row, false, "Studio").description).toContain("in every project on Studio.");
  });

  it("stays as it was when nothing else uses it", () => {
    const off = server({ agents: [agent("claude", false, false), agent("codex", false, true)] });
    expect(switchedText(off, false, null)).toEqual({
      title: "context7 is off in this project.",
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

describe("restarting the agents a change reaches", () => {
  const claude = { agent: "claude" as const, midTurn: false };
  const codex = { agent: "codex" as const, midTurn: false };

  it("says nothing with none running", () => {
    expect(restartOffer([], true)).toBeNull();
  });

  it("names a lone agent and counts several", () => {
    expect(restartOffer([claude], false)).toEqual({ text: "Claude Code runs it until it restarts.", label: "Restart Claude Code" });
    expect(restartOffer([codex], true)?.text).toBe("Codex uses it once it restarts.");
    expect(restartOffer([claude, claude, codex], true)).toEqual({ text: "3 agents use it once they restart.", label: "Restart 3 agents" });
  });

  it("says which wait for their turn to end", () => {
    const busy = { ...claude, midTurn: true };
    expect(restartOffer([busy], true)?.text).toContain("It's working now, so it restarts when it finishes.");
    expect(restartOffer([busy, codex], true)?.text).toContain("One is working and restarts when it finishes.");
    expect(restartOffer([busy, busy, codex], true)?.text).toContain("2 are working and restart when they finish.");
    expect(restartOffer([busy, busy], true)?.text).toContain("each restarts when it finishes.");
  });
});

describe("why a server isn't used", () => {
  it("says what to check before allowing one that came with the project", () => {
    const waiting = { kind: "approval" as const, text: "Waiting to be allowed in Claude Code. Switch it on to allow it." };
    expect(blockedText(waiting, true, null)).toContain("until you allow it. Check the command below first.");
    expect(blockedText(waiting, false, null)).toContain("Check the address below first.");
    expect(blockedText({ ...waiting, turnedDown: true }, true, null)).toContain("turned down");
  });

  it("sends a folder Codex doesn't trust to Codex", () => {
    expect(blockedText({ kind: "trust", text: "" }, true, null)).toContain("trust this folder");
  });
});

describe("a program that isn't there", () => {
  const missing = (program: string) => ({ kind: "missing" as const, text: "", program });

  it("is named on the row without its folder", () => {
    expect(notFound("uvx")).toBe("uvx not found");
    expect(notFound("/opt/tools/mcp-db")).toBe("mcp-db not found");
    expect(notFound("C:\\tools\\mcp.exe")).toBe("mcp.exe not found");
  });

  it("says on the page which computer lacks it", () => {
    expect(blockedText(missing("uvx"), true, null)).toBe(
      "uvx isn't installed on this computer, so no agent can start this server. Install it, or change the command below.",
    );
    expect(blockedText(missing("uvx"), true, "Studio")).toContain("uvx isn't installed on Studio,");
    expect(blockedText(missing("/opt/tools/mcp-db"), true, null)).toContain("/opt/tools/mcp-db isn't on this computer,");
  });
});
