import { describe, expect, it } from "vitest";
import { codexBox } from "./codexScreen";

const screen = (row: string, hint = "") => ["› say hi", "• Hi!", "", row, "", "  GPT-6.3 medium · /shop", hint];

describe("codexBox", () => {
  it("reads what's typed, in shell mode too", () => {
    for (const row of ["› Delete the old prices", "! ls", "!"]) {
      expect(codexBox(screen(row), screen(row))).toBe(row);
    }
  });

  it("leaves out the placeholder, faint or told by the hint under an empty box", () => {
    const empty = "› Ask Codex to do anything";
    expect(codexBox(screen(empty), screen("›"))).toBe("›");
    const hinted = screen(empty, "  ← for agents · ? for shortcuts");
    expect(codexBox(hinted, hinted)).toBe("›");
  });

  it("is null while a panel is up in its place", () => {
    const panel = screen("› Overview", "  ←/→ tabs · ↑/↓ select · esc close");
    expect(codexBox(panel, panel)).toBeNull();
    expect(codexBox(["storefront %"], ["storefront %"])).toBeNull();
  });
});
