import { beforeEach, describe, expect, it, vi } from "vitest";

const files = vi.hoisted(() => ({ project: "", repo: "" }));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => files.project,
  SaveConfig: async (_: string, text: string) => void (files.project = text),
  ReadRepoConfig: async () => files.repo,
  SaveRepoConfig: async (_: string, text: string) => void (files.repo = text),
}));

import { setServiceProfiles } from "./serviceProfiles";

const REPO = `services:
  web: npm start
  api: go run .
profiles:
  default: [web]
  full: [web, api]
`;

beforeEach(() => Object.assign(files, { project: "services:\n  mine: ./mine\n", repo: REPO }));

describe("the profiles a service is in", () => {
  it("keeps a service only this computer has out of the shared file", async () => {
    await setServiceProfiles("shop", "mine", ["full"]);
    expect(files.repo).toBe(REPO);
    expect(files.project).toContain("full: [ web, api, mine ]");
    expect(files.project).not.toContain("default");
  });

  it("changes the shared profile for a service the shared file has", async () => {
    await setServiceProfiles("shop", "api", ["default"]);
    expect(files.repo).toContain("default: [web, api]");
    expect(files.repo).toContain("full: [web]");
    expect(files.project).not.toContain("profiles");
  });

  it("changes the project's own profile where it is, which is the one in force", async () => {
    files.project += "profiles:\n  full: [api]\n";
    await setServiceProfiles("shop", "mine", ["full"]);
    expect(files.repo).toBe(REPO);
    expect(files.project).toContain("full: [api, mine]");
  });
});
