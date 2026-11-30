import { describe, expect, it } from "vitest";
import { handoffPrompt, handoffSourceOf, otherAgents } from "./agentHandoff";
import { makeTerminal } from "./paneTree";

const saved = { name: "webhook-retry", path: "/home/me/.lpm/memory/api/webhook-retry.md" };

describe("handoffSourceOf", () => {
  it("reads a Claude tab's conversation, its title and its memory session", () => {
    const tab = makeTerminal("pty-1", "Claude Code", {
      resumeCmd: "claude --resume 1b2c3d",
      sessionTitle: " Webhook retries ",
      memory: { session: "webhooks" },
    });
    expect(handoffSourceOf(tab)).toEqual({
      provider: "claude",
      sessionId: "1b2c3d",
      title: "Webhook retries",
      session: "webhooks",
    });
  });

  it("reads a Codex tab once it has a session", () => {
    expect(handoffSourceOf(makeTerminal("pty-2", "Codex", { resumeCmd: "codex resume 9f8e" }))).toMatchObject({
      provider: "codex",
      sessionId: "9f8e",
    });
    expect(handoffSourceOf(makeTerminal("pty-3", "Codex", { startCmd: "codex" }))).toBeNull();
  });

  it("has nothing for a shell", () => {
    expect(handoffSourceOf(makeTerminal("pty-4", "Terminal 1"))).toBeNull();
  });
});

describe("otherAgents", () => {
  it("offers every agent but the conversation's own, in launch order", () => {
    expect(otherAgents("claude")).toEqual(["codex", "gemini", "opencode"]);
    expect(otherAgents("codex")).toEqual(["claude", "gemini", "opencode"]);
  });
});

describe("handoffPrompt", () => {
  it("runs the memory skill in Claude and names the file", () => {
    const prompt = handoffPrompt("claude", "codex", saved);
    expect(prompt.startsWith("/lpm-memory webhook-retry This work was handed over from Codex")).toBe(true);
    expect(prompt).toContain(saved.path);
  });

  it("mentions the skill the way other agents read it", () => {
    expect(handoffPrompt("codex", "claude", saved).startsWith("$lpm-memory webhook-retry This work was handed over from Claude Code")).toBe(true);
    expect(handoffPrompt("gemini", "claude", saved).startsWith("$lpm-memory webhook-retry ")).toBe(true);
  });
});
