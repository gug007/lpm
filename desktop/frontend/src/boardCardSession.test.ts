import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({ LoadTerminals: vi.fn(), SaveTerminals: vi.fn() }));

import { unopenedSession } from "./boardCardSession";
import type { BoardCard } from "./boardModel";
import { forgetProjectTerminals, updateProjectTerminalsCache, type PersistedTab } from "./terminals";
import type { ProjectTab } from "./types";

const card = (key: string, terminalId: string | null, tabs?: Partial<ProjectTab>[]) =>
  ({ project: { name: "web", tabs }, agent: { key, terminalId } }) as unknown as BoardCard;
const saved = (...tabs: PersistedTab[]) =>
  updateProjectTerminalsCache("web", { detailView: "terminal", panes: { kind: "leaf", tabs } });

beforeEach(() => forgetProjectTerminals("web"));

describe("unopenedSession", () => {
  it("is the conversation of the saved tab its terminal belongs to", () => {
    saved({ label: "One", keptId: "web-1", resumeCmd: "codex resume x-1" }, { label: "Two", keptId: "web-2", resumeCmd: "codex resume x-2" });
    expect(unopenedSession(card("codex_web-2", "web-2"))).toEqual({ provider: "codex", sessionId: "x-2" });
  });

  it("is the one a Claude or OpenCode status is kept under", () => {
    expect(unopenedSession(card("claude_code_c-1", "web-1"))).toEqual({ provider: "claude", sessionId: "c-1" });
    expect(unopenedSession(card("opencode_o-1", "web-1"))).toEqual({ provider: "opencode", sessionId: "o-1" });
  });

  it("is what the connected computer holding the tab says", () => {
    const tabs = [{ id: "web-1", session: { provider: "codex" as const, sessionId: "x-9" } }];
    expect(unopenedSession(card("codex_web-1", "web-1", tabs))).toEqual({ provider: "codex", sessionId: "x-9" });
    const odd = [{ id: "web-1", session: { provider: "codex" as const, sessionId: "; rm -rf ~" } }];
    expect(unopenedSession(card("codex_web-1", "web-1", odd))).toBeNull();
  });

  it("is unknown for a status kept under its tab, an agent that was quit or a closed tab", () => {
    expect(unopenedSession(card("codex_web-1", "web-1"))).toBeNull();
    expect(unopenedSession(card("claude_code_web-1", "web-1"))).toBeNull();
    expect(unopenedSession(card("claude_code_c-1", null))).toBeNull();
    saved({ label: "One", keptId: "web-1", resumeCmd: "codex resume x-1", agentEnded: true });
    expect(unopenedSession(card("codex_web-1", "web-1"))).toBeNull();
  });
});
