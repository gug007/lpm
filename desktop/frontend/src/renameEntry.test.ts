import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ files: {} as Record<string, string> }));

vi.mock("../bridge/commands", () => ({
  ReadConfig: async () => h.files.project,
  SaveConfig: async (_name: string, content: string) => void (h.files.project = content),
  ReadRepoConfig: async () => h.files.repo,
  SaveRepoConfig: async (_name: string, content: string) => void (h.files.repo = content),
}));

import { renameProfile } from "./profileConfig";
import { renameService } from "./serviceConfig";

const CONFIG = `services:
  web:
    cmd: npm run dev
    dependsOn: [api]
  # Needs the VPN
  api: go run . # port 8080
  worker: node worker.js
profiles:
  all: [web, api, worker]
  # What the phone app needs
  phone: [api]
  site: [web]
`;

beforeEach(() => {
  h.files = { project: CONFIG, repo: "" };
});

describe("renameService", () => {
  it("keeps the service in its place, with its comments", async () => {
    await renameService("app", "api", "backend");
    expect(h.files.project).toBe(
      CONFIG.replace("  api: go", "  backend: go")
        .replace("dependsOn: [api]", "dependsOn: [backend]")
        .replace("[web, api, worker]", "[web, backend, worker]")
        .replace("phone: [api]", "phone: [backend]"),
    );
  });

  it("does the same in the repo's config", async () => {
    h.files = { project: "name: app\n", repo: CONFIG };
    await renameService("app", "worker", "jobs");
    expect(h.files).toEqual({ project: "name: app\n", repo: CONFIG.replace("worker:", "jobs:").replace("api, worker]", "api, jobs]") });
  });

  it("leaves the files alone when no layer has the service", async () => {
    await renameService("app", "db", "database");
    expect(h.files).toEqual({ project: CONFIG, repo: "" });
  });
});

describe("renameProfile", () => {
  it("keeps the profile in its place, with its comments", async () => {
    await renameProfile("app", "phone", "mobile");
    expect(h.files.project).toBe(CONFIG.replace("  phone:", "  mobile:"));
  });
});
