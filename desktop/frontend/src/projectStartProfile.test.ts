import { describe, expect, it } from "vitest";
import { offersEveryService, projectStartProfile, startLabelProfile } from "./projectStartProfile";

const profiles = [
  { name: "api", services: ["api"] },
  { name: "web", services: ["web"] },
];

describe("projectStartProfile", () => {
  it("uses the active profile", () => {
    expect(projectStartProfile({ activeProfile: "api", lastProfile: "web" })).toBe("api");
  });

  it("uses the last one once the project has stopped", () => {
    expect(projectStartProfile({ activeProfile: "", lastProfile: "web" })).toBe("web");
  });

  // Naming the first profile started `backend` here instead of `default`.
  it("leaves the choice to the backend when none was used", () => {
    expect(projectStartProfile({ activeProfile: "", lastProfile: "" })).toBe("");
    expect(projectStartProfile({ activeProfile: "" })).toBe("");
  });
});

describe("startLabelProfile", () => {
  it("names the last profile used, but not every service", () => {
    expect(startLabelProfile({ lastProfile: "web", profiles })).toBe("web");
    expect(startLabelProfile({ lastProfile: "default", profiles })).toBe("");
    expect(startLabelProfile({ profiles })).toBe("");
  });
});

describe("offersEveryService", () => {
  it("is for a project whose profiles have no default", () => {
    expect(offersEveryService({ profiles })).toBe(true);
    expect(offersEveryService({ profiles: [...profiles, { name: "default", services: ["web"] }] })).toBe(false);
    expect(offersEveryService({ profiles: [] })).toBe(false);
  });
});
