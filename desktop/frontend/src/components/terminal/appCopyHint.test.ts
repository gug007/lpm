// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { viewportShowsAppCopyHint } from "./appCopyHint";

async function screen(lines: string[], rows = 12): Promise<Terminal> {
  const term = new Terminal({ cols: 100, rows, allowProposedApi: true });
  await new Promise<void>((resolve) => term.write(lines.join("\r\n"), resolve));
  return term;
}

describe("viewportShowsAppCopyHint", () => {
  it("sees Claude Code's selection hints", async () => {
    for (const hint of [
      "  esc to clear · ctrl+c to copy",
      "  shift+click to native select",
      "  option+click to native select",
    ]) {
      expect(viewportShowsAppCopyHint(await screen(["❯ ", hint])), hint).toBe(true);
    }
  });

  // Codex's bottom row while a drag selection is up: 0.178 on macOS draws Ctrl
  // as "⌃", 0.163 on Linux as "^".
  it("sees Codex's selection hints", async () => {
    const composer = ["› Ask Codex to do anything", "", "  GPT-6.3-Astra default · ~/notes-api"];
    for (const hint of [
      "  ⌃c copy · enter copy & follow · esc clear",
      "  ^c copy · enter copy & follow · esc clear",
      "  ctrl + c copy · enter copy & follow · esc clear",
    ]) {
      expect(viewportShowsAppCopyHint(await screen([...composer, hint])), hint).toBe(true);
    }
  });

  // Codex's keyboard selection copies with y, not Ctrl+C.
  it("stays off for Codex's keyboard selection", async () => {
    expect(
      viewportShowsAppCopyHint(await screen(["› Ask Codex", "  y copy · enter copy & latest · esc clear · q close"])),
    ).toBe(false);
  });

  it("stays off without a selection hint", async () => {
    expect(
      viewportShowsAppCopyHint(
        await screen([
          "› Ask Codex to do anything",
          "",
          "  GPT-6.3-Astra default · ~/notes-api",
          "  ← for agents · ? for shortcuts",
        ]),
      ),
    ).toBe(false);
    expect(viewportShowsAppCopyHint(await screen(["❯ ", "  ? for shortcuts"]))).toBe(false);
  });

  it("ignores a hint that is only quoted in the transcript", async () => {
    expect(
      viewportShowsAppCopyHint(
        await screen(["Press ^c copy to copy it", "", "one", "two", "three", "  ? for shortcuts"]),
      ),
    ).toBe(false);
    expect(viewportShowsAppCopyHint(await screen(["  and then type ^copy", "  ? for shortcuts"]))).toBe(false);
  });
});
