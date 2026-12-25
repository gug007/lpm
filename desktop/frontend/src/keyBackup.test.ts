import { describe, expect, it } from "vitest";
import { backedUpWhen, restoreProblem } from "./keyBackup";

describe("backedUpWhen", () => {
  const now = new Date(2026, 10, 2, 10, 15).getTime();

  it("says today and yesterday, then the date", () => {
    expect(backedUpWhen(new Date(2026, 10, 2, 0, 5).getTime(), now)).toBe("today");
    expect(backedUpWhen(new Date(2026, 10, 1, 23, 55).getTime(), now)).toBe("yesterday");
    expect(backedUpWhen(new Date(2025, 5, 9).getTime(), now)).toMatch(/^on .*2025/);
  });
});

describe("restoreProblem", () => {
  it("puts each failure beside what has to change", () => {
    expect(restoreProblem("restored")).toBeNull();
    expect(restoreProblem("wrongPassword")?.about).toBe("password");
    expect(restoreProblem("notABackup")?.about).toBe("file");
    expect(restoreProblem("unreadable")?.about).toBe("file");
    expect(restoreProblem("otherNotes")?.about).toBe("file");
    expect(restoreProblem("otherKey")?.about).toBe("key");
  });

  it("names where the other key is kept on each platform", () => {
    expect(restoreProblem("otherKey", "macos")?.text).toMatch(/^This Mac .*Keychain Access/);
    expect(restoreProblem("otherKey", "windows")?.text).toMatch(/^This computer .*Credential Manager/);
    expect(restoreProblem("otherKey", "linux")?.text).toContain("~/.lpm/vault-key");
  });
});
