import { afterEach, describe, expect, it, vi } from "vitest";
import { serviceCommands } from "./services";
import { projects, type Project } from "./state";

vi.mock("../ipc", () => ({ emitEvent: vi.fn() }));

const shop = (): Project => ({
  name: "shop",
  root: "~/Projects/shop",
  remote: false,
  worktree: false,
  services: [
    { name: "web", cmd: "npm run dev", log: [] },
    { name: "worker", cmd: "node worker.js", log: [] },
  ],
  actions: [],
  profiles: [
    { name: "frontend", services: ["web"] },
    { name: "default", services: ["web", "worker"] },
  ],
  zones: [],
  running: new Set(),
  activeProfile: "",
  git: { branch: "main", upstream: true, ahead: 0, behind: 0, branches: [], changes: [] },
  files: {},
});

afterEach(() => {
  vi.useRealTimers();
  projects.clear();
});

describe("start_project", () => {
  // As the backend does: none named starts `default` and reports the profile
  // the running services match.
  it("starts the default profile when none is named, and reports it", () => {
    vi.useFakeTimers();
    const p = shop();
    projects.set(p.name, p);

    serviceCommands.start_project({ name: "shop", profile: "" });

    expect([...p.running].sort()).toEqual(["web", "worker"]);
    expect(p.activeProfile).toBe("default");
  });

  it("keeps the profile it was asked for", () => {
    vi.useFakeTimers();
    const p = shop();
    projects.set(p.name, p);

    serviceCommands.start_project({ name: "shop", profile: "frontend" });

    expect([...p.running]).toEqual(["web"]);
    expect(p.activeProfile).toBe("frontend");
  });
});
