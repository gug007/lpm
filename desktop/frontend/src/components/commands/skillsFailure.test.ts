import { describe, expect, it } from "vitest";
import { skillsFailure } from "./skillsFailure";

describe("why the skills couldn't be read", () => {
  it("is one plain sentence that names the connected computer", () => {
    for (const raw of ["peer not connected", "peer disconnected", "peer request timed out", "peer turned off"]) {
      const text = skillsFailure(raw, "Studio");
      expect(text, raw).toMatch(/Studio.*\.$/);
      expect(text, raw).not.toMatch(/peer/i);
    }
  });

  it("never shows a raw error", () => {
    const raw = "read /Users/sam/.agents: Permission denied (os error 13)";
    expect(skillsFailure(raw, null)).toBe("lpm isn't allowed to open the folder they're in.");
    expect(skillsFailure("invalid utf-8 at byte 12", null)).toBe("Something went wrong while opening their files.");
    expect(skillsFailure("invalid utf-8 at byte 12", "Studio")).toBe("Something went wrong on Studio.");
  });
});
