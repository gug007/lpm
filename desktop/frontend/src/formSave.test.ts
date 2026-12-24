import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ project: "" }));

vi.mock("../bridge/commands", () => ({
  ReadConfig: async () => h.project,
  SaveConfig: async (_name: string, content: string) => void (h.project = content),
  ReadRepoConfig: async () => "",
}));

import { renameProfile, replaceProfile } from "./profileConfig";
import { renameService, replaceService } from "./serviceConfig";

const config = ({ web = "web", mode = "dev", phone = "phone", phoneRuns = "[api, web]" } = {}) => `services:
  api: go run . # port 8080
  # Needs the VPN
  ${web}:
    cmd: npm run dev # vite
    env: {MODE: ${mode}, HOST: local} # env note
    dependsOn: [api] # deps
profiles:
  # What the phone app needs
  ${phone}: ${phoneRuns} # no worker
`;

const webPatch = (mode = "dev") => ({
  set: { cmd: "npm run dev", env: { MODE: mode, HOST: "local" }, dependsOn: ["api"] },
  remove: ["cwd", "port"],
});

beforeEach(() => {
  h.project = config();
});

describe("saving the service form", () => {
  it("changes only the name when only the name is new", async () => {
    await renameService("app", "web", "site");
    await replaceService("app", "site", webPatch());
    expect(h.project).toBe(config({ web: "site", phoneRuns: "[api, site]" }));
  });

  it("changes only the value that is new", async () => {
    await replaceService("app", "web", webPatch("prod"));
    expect(h.project).toBe(config({ mode: "prod" }));
  });

  it("keeps the comment of a service written as just its command", async () => {
    await replaceService("app", "api", { set: { cmd: "go run .", port: 8080 }, remove: [] });
    expect(h.project).toBe(
      config().replace("  api: go run . # port 8080\n", "  api:\n    # port 8080\n    cmd: go run .\n    port: 8080\n"),
    );
  });
});

describe("saving a service whose env another one shares", () => {
  const SHARED = `services:
  api:
    cmd: go run .
    env: &env { MODE: dev }
  web:
    cmd: npm run dev
    env: *env
`;

  beforeEach(() => {
    h.project = SHARED;
  });

  it("leaves the shared env alone when it is the same", async () => {
    await replaceService("app", "api", { set: { cmd: "go run ./api", env: { MODE: "dev" } }, remove: [] });
    expect(h.project).toBe(SHARED.replace("go run .", "go run ./api"));
  });

  it("never changes the other service's env", async () => {
    const save = replaceService("app", "api", { set: { cmd: "go run .", env: { MODE: "prod" } }, remove: [] });
    await expect(save).rejects.toThrow("Unresolved alias");
    expect(h.project).toBe(SHARED);
  });

  it("gives the service that borrows it an env of its own", async () => {
    await replaceService("app", "web", { set: { cmd: "npm run dev", env: { MODE: "prod" } }, remove: [] });
    expect(h.project).toBe(SHARED.replace("env: *env", "env:\n      MODE: prod"));
  });
});

describe("saving the profile form", () => {
  it("changes only the name when only the name is new", async () => {
    await renameProfile("app", "phone", "mobile");
    await replaceProfile("app", "mobile", ["api", "web"]);
    expect(h.project).toBe(config({ phone: "mobile" }));
  });

  it("keeps the comments when the services change", async () => {
    await replaceProfile("app", "phone", ["web"]);
    expect(h.project).toBe(config({ phoneRuns: "[web]" }));
  });
});
