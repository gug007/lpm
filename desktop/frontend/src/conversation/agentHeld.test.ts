import { describe, expect, it } from "vitest";
import { readHeld } from "./agentHeld";

const RULE = "─".repeat(40);
const MODE = "  ⏵⏵ accept edits on (shift+tab to cycle) · esc to interrupt";
const screen = (above: string[], below: string[] = [MODE]) => [...above, RULE, "❯ ", RULE, ...below];

describe("readHeld", () => {
  it("says why and when a request is tried again", () => {
    expect(readHeld(screen(["❯ Explain it", "", "✻ 500 Internal server error · retrying in 9s · attempt 5/10    ", ""]))).toEqual({
      kind: "retry",
      reason: "500 Internal server error",
      secs: 9,
      attempt: 5,
      of: 10,
    });
    expect(
      readHeld(screen(["✽ Connection refused — a firewall or proxy ma… · retrying in 1m 4s · attempt 4/10"])),
    ).toMatchObject({ reason: "Connection refused — a firewall or proxy ma…", secs: 64, attempt: 4 });
    expect(readHeld(screen(["✻ 500 Internal server error · retrying in", "  9s · attempt 5/10"]))).toMatchObject({ attempt: 5 });
  });

  it("leaves words about a retry, and one further up, alone", () => {
    expect(readHeld(screen(["⏺ The client logs retrying in 9s and stops."]))).toBeNull();
    expect(
      readHeld(screen(["✻ 500 Server error · retrying in 9s · attempt 5/10", "⏺ Done.", "a", "b", "c"])),
    ).toBeNull();
    expect(readHeld(["✻ 500 Server error · retrying in 9s · attempt 5/10"])).toBeNull();
  });

  it("says when the conversation is being summed up", () => {
    const line = "✻ Compacting conversation… (25m 4s · ↓ 18.4k tokens)";
    expect(readHeld(screen(["⏺ 26 of 41 guides are done.", "", line, ""]))).toEqual({ kind: "compact" });
    expect(readHeld(screen([line, "  ⎿  ☒ a", "     ☐ b", "     ☐ c", "     ☐ d", "     ☐ e"]))).toEqual({ kind: "compact" });
    expect(readHeld(screen(["⏺ Compacting conversation… is what it says."]))).toBeNull();
    expect(readHeld(screen(["❯ Compacting conversation… why?"]))).toBeNull();
    expect(readHeld(screen(["  ⎿  ✻ Compacting conversation…"]))).toBeNull();
    expect(readHeld([line])).toBeNull();
  });

  it("says when a turn its plan's limit stopped goes on by itself", () => {
    const below = (line: string) => screen(["∷ Usage limit reached"], ["  ⚠ Usage limit reached · limit resets 4am", line, MODE]);
    expect(readHeld(below("    Continuing automatically at 4am · esc to cancel"))).toEqual({ kind: "limit", when: "at 4am" });
    expect(readHeld(below("    Continuing shortly · esc to cancel"))).toEqual({ kind: "limit", when: "shortly" });
    expect(readHeld(screen(["∷ Usage limit reached · set to continue automatically at 4am"]))).toBeNull();
  });
});
