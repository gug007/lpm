import { describe, expect, it } from "vitest";
import { originalProjectName } from "./projectOriginal";

describe("originalProjectName", () => {
  const projects = [
    { name: "web" },
    { name: "web-ab12cd", parentName: "web" },
    { name: "peer-0a1b2c3d-api" },
    { name: "peer-0a1b2c3d-api-ef34gh", parentName: "peer-0a1b2c3d-api" },
    { name: "loop-a", parentName: "loop-b" },
    { name: "loop-b", parentName: "loop-a" },
  ];

  it("names a copy's original and an original itself", () => {
    expect(originalProjectName("web-ab12cd", projects)).toBe("web");
    expect(originalProjectName("web", projects)).toBe("web");
    expect(originalProjectName("peer-0a1b2c3d-api-ef34gh", projects)).toBe("peer-0a1b2c3d-api");
  });

  it("keeps a project it doesn't know under its own name", () => {
    expect(originalProjectName("gone-123456", projects)).toBe("gone-123456");
  });

  it("stops on a parent loop", () => {
    expect(originalProjectName("loop-a", projects)).toBe("loop-b");
  });
});
