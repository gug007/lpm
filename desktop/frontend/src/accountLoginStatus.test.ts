import { describe, expect, it } from "vitest";
import { changedHint, signedInLine } from "./accountLoginStatus";

describe("signedInLine", () => {
  it("names the account and its plan", () => {
    expect(signedInLine({ signedIn: true, email: "ada@example.com", planLabel: "Max 20x" })).toBe(
      "Signed in as ada@example.com · Max 20x",
    );
  });

  it("leaves out what isn't known", () => {
    expect(signedInLine({ signedIn: true, email: "ada@example.com", planLabel: "" })).toBe(
      "Signed in as ada@example.com",
    );
    expect(signedInLine({ signedIn: true, email: "", planLabel: "Pro" })).toBe("Signed in · Pro");
    expect(signedInLine({ signedIn: true, email: "", planLabel: "" })).toBe("Signed in");
  });
});

describe("changedHint", () => {
  it("names the projects the new login takes over, a few at most", () => {
    const back = "to go back to the old one.";
    expect(changedHint([], "codex")).toBe(`Switch accounts on chatgpt.com ${back}`);
    expect(changedHint(["shop"], "claude")).toBe(`shop will run on this login. Switch accounts on claude.ai ${back}`);
    expect(changedHint(["a", "b", "c", "d"], "claude")).toContain("a, b, c and d will run on this login.");
    expect(changedHint(["a", "b", "c", "d", "e"], "claude")).toContain("a, b, c and 2 more projects will run on this login.");
  });
});
