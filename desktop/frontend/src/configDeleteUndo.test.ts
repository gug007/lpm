import { beforeEach, describe, expect, it, vi } from "vitest";

const files = vi.hoisted(() => ({ project: "", repo: "", global: "" }));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => files.project,
  SaveConfig: async (_: string, text: string) => void (files.project = text),
  ReadRepoConfig: async () => files.repo,
  SaveRepoConfig: async (_: string, text: string) => void (files.repo = text),
  ReadGlobalConfig: async () => files.global,
  SaveGlobalConfig: async (text: string) => void (files.global = text),
}));

import { deleteAction } from "./actionConfig";
import { deleteProfile } from "./profileConfig";
import { deleteService } from "./serviceConfig";

const ACTIONS = `name: shop
actions:
  # Every unit test.
  test:
    cmd: npm test   # fast
    inputs:
      filter: { type: text }

  lint: npm run lint
  build: npm run build
`;
const SERVICES = `services:
  db: pg_ctl start
  # The server.
  api:
    cmd: go run .
    dependsOn: [db]
  web: npm run dev
profiles:
  full: [db, api, web] # everything
  back:
    - db
    - api
`;

beforeEach(() => Object.assign(files, { project: "", repo: "", global: "" }));

describe("undoing a delete", () => {
  it("writes the action back as it was, in the file it came from", async () => {
    files.project = "name: shop\n";
    files.repo = ACTIONS;
    const undo = await deleteAction("shop", "test");
    expect(files.repo).not.toContain("npm test");
    await undo();
    expect(files.repo).toBe(ACTIONS);
    expect(files.project).toBe("name: shop\n");
  });

  it("keeps what was written there since, and puts the action in its old place", async () => {
    files.project = ACTIONS;
    const undo = await deleteAction("shop", "lint");
    files.project += "  deploy: ./deploy.sh\n";
    await undo();
    const keys = [...files.project.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
    expect(keys).toEqual(["test", "lint", "build", "deploy"]);
    expect(files.project).toContain("# Every unit test.");
  });

  it("puts a service back into its profiles and into what depends on it", async () => {
    files.project = SERVICES;
    const undo = await deleteService("shop", "db");
    expect(files.project).not.toMatch(/\bdb\b/);
    await undo();
    expect(files.project).toBe(SERVICES);

    const again = await deleteService("shop", "db");
    files.project = files.project.replace("npm run dev", "npm start");
    await again();
    expect(files.project).toContain("full: [db, api, web] # everything");
    expect(files.project).toContain("dependsOn: [db]");
    expect(files.project).toContain("    - db\n    - api");
    expect(files.project).toContain("npm start");
  });

  it("writes a profile back", async () => {
    files.project = SERVICES;
    const undo = await deleteProfile("shop", "full");
    await undo();
    expect(files.project).toBe(SERVICES);
  });
});
