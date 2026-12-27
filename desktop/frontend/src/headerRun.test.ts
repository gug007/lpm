import { describe, expect, it } from "vitest";
import { headerRun, headerRunText } from "./headerRun";
import type { ProjectInfo } from "./types";

const services = [{ name: "web" }, { name: "api" }, { name: "worker" }];
const profiles = [
  { name: "default", services: ["web", "api"] },
  { name: "frontend", services: ["web"] },
];
const project = (over: Record<string, unknown> = {}) =>
  ({ running: false, services: [], allServices: services, profiles, activeProfile: "", lastProfile: "", ...over }) as unknown as ProjectInfo;
const text = (over?: Record<string, unknown>) => headerRunText(headerRun(project(over)));

describe("headerRun", () => {
  it("names what a start brings up", () => {
    expect(text()).toBe("Start web and api");
    expect(text({ lastProfile: "frontend" })).toBe("Start frontend: web");
    expect(text({ profiles: [] })).toBe("Start web, api and worker");
    expect(text({ profiles: profiles.slice(1), lastProfile: "default" })).toBe("Start web, api and worker");
  });

  it("keeps a long list short", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ name: `s${i + 1}` }));
    expect(text({ profiles: [], allServices: many })).toBe("Start s1, s2, s3, s4, s5 and 4 more");
  });

  it("names what a stop takes down", () => {
    const running = { running: true, activeProfile: "default" };
    expect(text({ ...running, services: [{ name: "web" }, { name: "api", exited: true, exitCode: 1 }] })).toBe("Stop web");
    const restarting = { at: 0, wait: 1, try: 1, of: 5 };
    expect(headerRun(project({ ...running, services: [{ name: "web", exited: true, exitCode: 1, restarting }] })).kind).toBe("stop");
    expect(headerRun(project({ ...running, services: [] })).kind).toBe("stop");
  });

  it("restarts once everything it started has ended", () => {
    const ended = [{ name: "web", exited: true, exitCode: 1 }, { name: "api", exited: true, exitCode: 0 }];
    expect(text({ running: true, services: ended })).toBe("Restart web and api");
  });
});
