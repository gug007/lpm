import { describe, expect, it } from "vitest";
import type { ListeningPort } from "./components/ports/portsModel";
import { claimElsewhere, claimInProject, nextFreePort } from "./portClaims";
import type { ProjectInfo, ServiceInfo } from "./types";

const svc = (name: string, port: number, configPort?: number) => ({ name, cmd: "", cwd: "", port, configPort }) as ServiceInfo;
const project = (name: string, services: ServiceInfo[], over: Partial<ProjectInfo> = {}) =>
  ({ name, allServices: services, actions: [], isRemote: false, ...over }) as unknown as ProjectInfo;
const shop = project("shop", [svc("web", 3000), svc("api", 3001)]);
const docs = project("docs", [svc("site", 4000)]);
const scope = (projects: ProjectInfo[], me = shop) => ({ projectName: me.name, services: me.allServices, projects });

describe("port claims", () => {
  it("names a service of the project", () => {
    expect(claimInProject(3000, scope([shop]))).toEqual({ service: "web", project: "" });
    expect(claimInProject(3002, scope([shop]))).toBeNull();
  });

  it("names another project's service, on the same computer only", () => {
    expect(claimElsewhere(4000, scope([shop, docs]))).toEqual({ service: "site", project: "docs" });
    expect(claimElsewhere(4000, scope([shop, { ...docs, name: "peer-0a1b2c3d-docs" }]))).toBeNull();
    expect(claimElsewhere(4000, scope([shop, { ...docs, isRemote: true }]))).toBeNull();
  });

  it("leaves a project's own copies out: they share its ports", () => {
    expect(claimElsewhere(3000, scope([shop, project("shop-2", shop.allServices, { parentName: "shop" })]))).toBeNull();
  });

  it("compares the port a copy really listens on", () => {
    const copy = project("shop-2", [svc("web", 3100, 3000)], { parentName: "shop", portOffset: 100 });
    expect(claimElsewhere(3900, scope([copy, docs], copy))).toEqual({ service: "site", project: "docs" });
    expect(claimElsewhere(4000, scope([copy, docs], copy))).toBeNull();
    expect(claimInProject(3000, scope([copy], copy))).toEqual({ service: "web", project: "" });
  });
});

describe("nextFreePort", () => {
  const busy = (port: number, machine = "local") => ({ port, machine }) as ListeningPort;

  it("skips every service, action and listening port", () => {
    expect(nextFreePort(3000, scope([shop, docs]))).toBe(3002);
    const taken = project("blog", [svc("web", 3002)], { actions: [{ port: [3003] }] as ProjectInfo["actions"] });
    expect(nextFreePort(3000, scope([shop, taken]), [busy(3004), busy(3005, "studio")])).toBe(3005);
  });

  it("has none past the last port", () => {
    expect(nextFreePort(65535, scope([shop]))).toBe(0);
  });
});
