import { describe, expect, it } from "vitest";
import { RESTORE_BOTH, RESTORE_CHAT, rewindOption, rewindSelected, showsPrompt, showsRewind } from "../../conversation/rewindScreen";
import type { Key } from "./keys";
import type { LookContext } from "./look";
import { claudeLook } from "./look-claude";
import { createRewind } from "./rewind";
import { palette } from "./theme";
import { demoConversation, recordPrompt, recordStep } from "./transcript";

const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");

function picker(sessionId: string) {
  const c: LookContext = { cols: 60, cwd: "~/p", project: "p", model: "Opus", sessionId, palette: palette() };
  const restored: { lines: string[]; prompt: string }[] = [];
  const rewind = createRewind(sessionId, claudeLook, () => c, (lines, prompt) => restored.push({ lines, prompt }));
  const rows = () => (rewind.lines(c) ?? []).map(plain);
  const press = (...keys: Key[]) => keys.forEach((key) => expect(rewind.key(key)).toBe(true));
  return { rewind, rows, press, restored };
}

describe("the demo's /rewind", () => {
  it("draws Claude's list and menu as lpm reads the real ones", () => {
    const id = "rewind-demo-a";
    recordPrompt(id, "Fix it", 1000);
    recordStep(id, { kind: "text", text: "Fixed." }, 3000);
    recordPrompt(id, "Bring the search box back\nand its shortcut", 4000);
    recordPrompt(id, "Fix it", 5000);
    const { rewind, rows, press, restored } = picker(id);
    expect(rewind.key({ name: "up" })).toBe(false);
    rewind.show();
    expect(rewindSelected(rows())).toBe("(current)");
    press({ name: "up" });
    expect(showsPrompt(rewindSelected(rows())!, "Fix it")).toBe(true);
    press({ name: "up" });
    expect(showsPrompt(rewindSelected(rows())!, "Bring the search box back\nand its shortcut")).toBe(true);
    press({ name: "up" }, { name: "enter" });
    expect(rewindSelected(rows())).toBeNull();
    expect(rewindOption(rows(), RESTORE_BOTH)).toBe("1");
    expect(rewindOption(rows(), RESTORE_CHAT)).toBe("2");
    press({ name: "text", text: "2" });
    expect(rewind.lines({} as LookContext)).toBeNull();
    expect(restored).toHaveLength(1);
    expect(restored[0].prompt).toBe("Fix it");
    expect(demoConversation(id)).toEqual([]);
  });

  it("goes back to the prompt picked, keeping the turns before it", () => {
    const id = "rewind-demo-b";
    recordPrompt(id, "One", 1000);
    recordStep(id, { kind: "text", text: "First answer." }, 2500);
    recordPrompt(id, "Two", 3000);
    recordStep(id, { kind: "text", text: "Second answer." }, 4000);
    const { rewind, rows, press, restored } = picker(id);
    rewind.show();
    press({ name: "up" }, { name: "enter" }, { name: "enter" });
    expect(restored[0].prompt).toBe("Two");
    const screen = restored[0].lines.map(plain).join("\n");
    expect(screen).toContain("First answer.");
    expect(screen).not.toContain("Second answer.");
    expect(showsRewind(restored[0].lines.map(plain))).toBe(false);
    expect(demoConversation(id).map((item) => item.kind)).toEqual(["prompt", "text"]);
    rewind.show();
    press({ name: "up" }, { name: "enter" }, { name: "escape" });
    expect(rewindSelected(rows())).not.toBeNull();
    press({ name: "escape" });
    expect(rewind.lines({} as LookContext)).toBeNull();
  });
});
