import { describe, expect, it } from "vitest";
import { nextSlots, portedServices, portPlan } from "./copyPorts";
import type { ProjectInfo, ServiceInfo } from "./types";

const service = (name: string, cmd: string, port: number, extra: Partial<ServiceInfo> = {}): ServiceInfo => ({
  name,
  cmd,
  cwd: "",
  port,
  ...extra,
});

const project = (over: Partial<ProjectInfo>) => ({ name: "app", services: [], allServices: [], ...over }) as ProjectInfo;

describe("portedServices", () => {
  it("lists services with a port, as the config writes it", () => {
    const original = project({
      allServices: [
        service("web", "next dev", 3100, { configPort: 3000 }),
        service("worker", "node worker.js", 0),
        service("api", "uvicorn main:app --port 8000", 8000),
        service("db", "postgres -p $PORT", 5432),
      ],
    });
    expect(portedServices(original)).toEqual([
      { name: "web", port: 3000, fixed: false },
      { name: "api", port: 8000, fixed: true },
      { name: "db", port: 5432, fixed: false },
    ]);
  });

  it("doesn't take a longer number for the port", () => {
    const [svc] = portedServices(project({ allServices: [service("web", "sleep 30000", 3000)] }));
    expect(svc.fixed).toBe(false);
  });

  it("doesn't take a $PORT fallback for the port, but another variable's", () => {
    const fixed = (cmd: string) => portedServices(project({ allServices: [service("web", cmd, 3000)] }))[0].fixed;
    expect(fixed("python3 -m http.server ${PORT:-3000}")).toBe(false);
    expect(fixed("serve --port ${LPM_PORT_WEB-3000}")).toBe(false);
    expect(fixed("serve --port ${DEV_PORT:-3000}")).toBe(true);
  });
});

describe("nextSlots", () => {
  it("fills the gaps copies left first", () => {
    const copies = [project({ portOffset: 100 }), project({ portOffset: 300 }), project({})];
    expect(nextSlots(copies, 100, 3)).toEqual([2, 4, 5]);
  });
});

describe("portPlan", () => {
  it("shows the first few copies' ports", () => {
    expect(portPlan(3000, [1], 100)).toBe("3100");
    expect(portPlan(3000, [1, 2, 3, 4], 100)).toBe("3100 · 3200 · 3300…");
  });
});
