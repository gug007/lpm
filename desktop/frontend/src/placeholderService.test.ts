import { describe, expect, it } from "vitest";
import { placeholderService } from "./placeholderService";
import type { ServiceInfo } from "./types";

const svc = (name: string, cmd: string, more?: Partial<ServiceInfo>) => ({ name, cmd, ...more }) as ServiceInfo;

describe("placeholderService", () => {
  it("is the placeholder only when it's all the project runs", () => {
    const dev = svc("dev", "echo 'configure me'");
    expect(placeholderService([dev])).toBe(dev);
    expect(placeholderService([dev, svc("web", "npm run dev")])).toBeNull();
    expect(placeholderService([svc("web", "npm run dev")])).toBeNull();
    expect(placeholderService([])).toBeNull();
  });

  it("is never a service some system has its own command for", () => {
    const mac = { configCmd: "echo 'configure me'", cmdMacos: "npm run dev" };
    expect(placeholderService([svc("dev", "npm run dev", mac)])).toBeNull();
    expect(placeholderService([svc("dev", "echo 'configure me'", { cmdLinux: "npm run dev" })])).toBeNull();
  });
});
