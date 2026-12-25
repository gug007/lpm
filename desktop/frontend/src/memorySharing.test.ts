import { describe, expect, it } from "vitest";
import { sharedMemoryNote } from "./memorySharing";
import { prefixName } from "./peer/markers";
import type { ProjectInfo } from "./types";

const project = (name: string, parentName?: string, label?: string) => ({ name, parentName, label }) as ProjectInfo;
const app = project("saas-app");
const copies = (n: number) => Array.from({ length: n }, (_, i) => project(`saas-app-${i + 1}`, "saas-app"));

describe("sharedMemoryNote", () => {
  it("is nothing for a project without copies", () => {
    expect(sharedMemoryNote("saas-app", [app, project("api"), project("api-1", "api")])).toBeNull();
  });

  it("names the original and the other copy, from a copy", () => {
    const projects = [app, ...copies(1), project("saas-app-x", "saas-app", "try-css-vars")];
    expect(sharedMemoryNote("saas-app-1", projects)).toBe(
      "saas-app and try-css-vars share this memory, so it goes from them too.",
    );
    expect(sharedMemoryNote("saas-app-1", [app, ...copies(1)])).toBe(
      "saas-app shares this memory, so it goes from there too.",
    );
  });

  it("counts many copies", () => {
    expect(sharedMemoryNote("saas-app-1", [app, ...copies(5)])).toBe(
      "saas-app and its 4 other copies share this memory, so it goes from them too.",
    );
    expect(sharedMemoryNote("saas-app", [app, ...copies(3)])).toBe(
      "saas-app's 3 copies share this memory, so it goes from them too.",
    );
  });

  it("names a paired computer's projects as they're called there", () => {
    const there = (name: string) => prefixName("abcd1234", name);
    expect(sharedMemoryNote(there("api-1"), [project(there("api-1"), there("api"))])).toBe(
      "api shares this memory, so it goes from there too.",
    );
  });
});
