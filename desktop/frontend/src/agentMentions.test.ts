import { describe, expect, it } from "vitest";
import { agentMentionItems, agentMentionText, findAgentMentions, hostTabId } from "./agentMentions";
import { findChips } from "./components/composerChips";

const ref = { name: "lpm todo and GTD UI concept", agent: "Claude Code", tab: "lpm-1796109542719" };

describe("agent mentions", () => {
  it("names the tab and tells the agent how to wait on it", () => {
    const text = agentMentionText(ref);
    expect(text.startsWith('"lpm todo and GTD UI concept" (Claude Code agent in lpm tab lpm-1796109542719: ')).toBe(true);
    expect(text).toContain('lpm when-done lpm-1796109542719 "<prompt>"');
  });

  it("is found again inside a sentence, exactly where it sits", () => {
    const text = agentMentionText(ref);
    const value = `Run the simplify skill when ${text} finishes.`;
    const [m] = findAgentMentions(value);
    expect(value.slice(m.start, m.end)).toBe(text);
    expect(m).toMatchObject(ref);
  });

  it("finds two references and nothing in plain text that mentions lpm tabs", () => {
    const a = agentMentionText(ref);
    const b = agentMentionText({ name: "builder", agent: "Codex", tab: "lpm-2" });
    expect(findAgentMentions(`after ${a} and ${b}`).map((m) => m.name)).toEqual([ref.name, "builder"]);
    expect(findAgentMentions('"x" (Claude agent in lpm tab 7: something else)')).toEqual([]);
  });

  it("stays a chip when a draft comes back", () => {
    const value = `review ${agentMentionText(ref)} next`;
    const [chip] = findChips(value, { projects: new Map(), saved: new Map() });
    expect(chip.spec).toMatchObject({ kind: "agent", label: ref.name, detail: "Claude Code" });
  });

  it("keeps a quote in a tab's name from ending it early", () => {
    const text = agentMentionText({ ...ref, name: 'fix "login"' });
    expect(findAgentMentions(text)[0].name).toBe("fix 'login'");
  });

  it("offers the other agent tabs only", () => {
    const items = agentMentionItems(
      [
        { id: "t1", label: "builder", cli: "claude" },
        { id: "t2", label: "zsh", cli: "" },
        { id: "t3", label: "me", cli: "codex" },
      ],
      "t3",
    );
    expect(items.map((i) => i.label)).toEqual(["builder"]);
    expect(items[0]).toMatchObject({ kind: "agent", detail: "Claude Code", terminalId: "t1" });
  });

  it("names a paired computer's tab by the id its own lpm knows", () => {
    expect(hostTabId("peer-0a1b2c3d-lpm-17")).toBe("lpm-17");
    expect(hostTabId("lpm-17")).toBe("lpm-17");
  });
});
