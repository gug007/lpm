import { describe, expect, it } from "vitest";
import { projectStartProfile } from "./projectStartProfile";

describe("projectStartProfile", () => {
  it("uses the active profile", () => {
    expect(projectStartProfile({ activeProfile: "api" })).toBe("api");
  });

  // Naming the first profile started `backend` here instead of `default`.
  it("leaves the choice to the backend when none is active", () => {
    expect(projectStartProfile({ activeProfile: "" })).toBe("");
  });
});
