import { describe, expect, it } from "vitest";
import { fromAddCommand, fromCommandLine, parsePasted, parseServerJson, splitCommandLine } from "./mcpParse";

describe("splitCommandLine", () => {
  it("splits on spaces and keeps quoted words whole", () => {
    expect(splitCommandLine(`npx -y "@scope/pkg" --root 'my dir' a\\ b`)).toEqual([
      "npx",
      "-y",
      "@scope/pkg",
      "--root",
      "my dir",
      "a b",
    ]);
  });

  it("keeps an empty quoted word and joins backslash-continued lines", () => {
    expect(splitCommandLine(`run "" x \\\n y`)).toEqual(["run", "", "x", "y"]);
  });
});

describe("fromCommandLine", () => {
  it("turns leading assignments into environment variables", () => {
    expect(fromCommandLine("API_KEY=abc DEBUG= node server.js --port 3")).toEqual({
      command: "node",
      args: ["server.js", "--port", "3"],
      env: [
        { key: "API_KEY", value: "abc" },
        { key: "DEBUG", value: "" },
      ],
    });
  });

  it("takes a lone assignment as the command", () => {
    expect(fromCommandLine("A=b")).toEqual({ command: "A=b", args: [], env: [] });
  });
});

describe("parseServerJson", () => {
  it("reads Claude Code's mcpServers and counts the rest", () => {
    const s = parseServerJson(
      JSON.stringify({
        mcpServers: {
          postgres: { command: "npx", args: ["-y", "pg"], env: { DATABASE_URL: "${DATABASE_URL}" } },
          other: { url: "https://x.dev/mcp" },
        },
      }),
    );
    expect(s).toEqual({
      name: "postgres",
      transport: "stdio",
      command: "npx",
      args: ["-y", "pg"],
      url: "",
      env: [{ key: "DATABASE_URL", value: "${DATABASE_URL}" }],
      headers: [],
      others: 1,
    });
  });

  it("reads an HTTP or SSE server with headers", () => {
    expect(parseServerJson(`{"figma": {"type": "http", "url": "https://mcp.figma.com/mcp", "headers": {"X": "1"}}}`)).toMatchObject({
      name: "figma",
      transport: "http",
      url: "https://mcp.figma.com/mcp",
      headers: [{ key: "X", value: "1" }],
    });
    expect(parseServerJson(`{"type": "sse", "url": "https://a.dev/sse"}`)).toMatchObject({ name: null, transport: "sse" });
    expect(parseServerJson(`{"mcpServers": {"g": {"httpUrl": "https://g.dev/mcp"}}}`)).toMatchObject({ transport: "http", url: "https://g.dev/mcp" });
  });

  it("reads VS Code's servers and OpenCode's command list", () => {
    expect(parseServerJson(`{"servers": {"gh": {"type": "stdio", "command": "gh-mcp"}}}`)).toMatchObject({ name: "gh", command: "gh-mcp" });
    expect(
      parseServerJson(`{"mcp": {"local": {"type": "local", "command": ["bun", "x", "srv"], "environment": {"A": "1"}}}}`),
    ).toMatchObject({ name: "local", command: "bun", args: ["x", "srv"], env: [{ key: "A", value: "1" }] });
  });

  it("takes a README fragment with a trailing comma, or none at all", () => {
    expect(parseServerJson(`"context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"], },`)).toMatchObject({
      name: "context7",
      args: ["-y", "@upstash/context7-mcp"],
    });
    expect(parseServerJson("not json")).toBeNull();
    expect(parseServerJson(`{"theme": "dark"}`)).toBeNull();
  });
});

describe("fromAddCommand", () => {
  it("reads claude mcp add with env and the command after --", () => {
    expect(fromAddCommand("claude mcp add -s user -e API_KEY=abc context7 -- npx -y @upstash/context7-mcp")).toEqual({
      name: "context7",
      transport: "stdio",
      command: "npx",
      args: ["-y", "@upstash/context7-mcp"],
      url: "",
      env: [{ key: "API_KEY", value: "abc" }],
      headers: [],
      others: 0,
    });
  });

  it("keeps the command's own flags as its arguments", () => {
    expect(fromAddCommand("claude mcp add pw npx @playwright/mcp@latest --headless -e X")).toMatchObject({
      command: "npx",
      args: ["@playwright/mcp@latest", "--headless", "-e", "X"],
    });
  });

  it("reads an HTTP server with a header, and Codex's bearer variable", () => {
    expect(fromAddCommand(`claude mcp add --transport http figma https://mcp.figma.com/mcp -H "X-Team: 1"`)).toMatchObject({
      name: "figma",
      transport: "http",
      url: "https://mcp.figma.com/mcp",
      headers: [{ key: "X-Team", value: "1" }],
    });
    expect(fromAddCommand("codex mcp add gh --url https://gh.dev/mcp --bearer-token-env-var GH_TOKEN")).toMatchObject({
      name: "gh",
      transport: "http",
      headers: [{ key: "Authorization", value: "Bearer ${GH_TOKEN}" }],
    });
  });

  it("leaves other lines alone", () => {
    expect(fromAddCommand("npx -y thing")).toBeNull();
    expect(fromAddCommand("claude mcp list")).toBeNull();
  });
});

describe("parsePasted", () => {
  it("picks JSON or an add command by how it starts", () => {
    expect(parsePasted(`  {"command": "x"}`)).toMatchObject({ command: "x" });
    expect(parsePasted("claude mcp add a -- b")).toMatchObject({ name: "a", command: "b" });
  });
});
