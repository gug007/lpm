import { describe, expect, it } from "vitest";
import type { AgentDialog } from "./agentDialog";
import { shownAsk } from "./peerAgentAsk";

const dialog = { id: "d1", question: "Allow edit?", options: [] } as unknown as AgentDialog & { id: string };

describe("shownAsk", () => {
  it("shows a question with choices the paired computer read under its wait", () => {
    expect(shownAsk({ dialog, key: "codex_a", ts: 5 })).toBe(dialog);
  });

  it("shows nothing for no read, no question, no wait or a form", () => {
    expect(shownAsk(null)).toBeNull();
    expect(shownAsk({ dialog: null, key: "codex_a" })).toBeNull();
    expect(shownAsk({ dialog })).toBeNull();
    expect(shownAsk({ dialog: { ...dialog, mcpForm: {} } as never, key: "codex_a" })).toBeNull();
  });
});
