// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceInfo } from "../../types";
import { StartMenu } from "./StartMenu";

const services = [{ name: "api", port: 0 }, { name: "web", port: 0 }] as unknown as ServiceInfo[];
const profiles = [
  { name: "backend", services: ["api"] },
  { name: "frontend", services: ["web"] },
];
const pick = vi.fn();
const noop = () => {};
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  pick.mockClear();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const show = (props: Partial<Parameters<typeof StartMenu>[0]> = {}) =>
  act(() =>
    root.render(
      <StartMenu
        profiles={profiles}
        services={services}
        activeProfile=""
        offersEveryService
        running={false}
        runningServiceNames={null}
        exited={new Map()}
        onRestart={noop}
        onPickProfile={pick}
        onToggleService={noop}
        onAddService={noop}
        onAddProfile={noop}
        onEditService={noop}
        onEditProfile={noop}
        {...props}
      />,
    ),
  );
const row = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name));

describe("StartMenu", () => {
  it("marks the profile the next Start runs", () => {
    show({ lastProfile: "frontend" });
    expect(row("frontend")?.textContent).toContain("Last used");
    expect(row("backend")?.textContent).not.toContain("Last used");
    show({ lastProfile: "frontend", running: true, activeProfile: "backend" });
    expect(host.textContent).not.toContain("Last used");
  });

  it("offers every service again once a profile is remembered", () => {
    show({ lastProfile: "default" });
    expect(row("All services")?.textContent).toContain("Last used");
    act(() => row("All services")!.click());
    expect(pick).toHaveBeenCalledWith("default");
    show({ offersEveryService: false });
    expect(row("All services")).toBeUndefined();
  });
});
