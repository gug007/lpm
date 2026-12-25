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
        onStop={noop}
        onClose={noop}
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

  it("stops a running profile from its square, and only closes from its row", () => {
    const stop = vi.fn();
    const close = vi.fn();
    show({ running: true, activeProfile: "backend", onStop: stop, onClose: close });
    const running = row("backend")!;
    act(() => running.click());
    expect(close).toHaveBeenCalledTimes(1);
    act(() => running.parentElement!.querySelector<HTMLElement>('[aria-label="Stop"]')!.click());
    expect(stop).toHaveBeenCalledTimes(1);
    expect(pick).not.toHaveBeenCalled();

    act(() => row("frontend")!.parentElement!.querySelector<HTMLElement>('[aria-label="Start"]')!.click());
    expect(pick).toHaveBeenCalledWith("frontend");
  });

  it("says how a crashed service ended in few letters, in full on hover", () => {
    show({
      running: true,
      exited: new Map([["api", { name: "api", port: 0, exited: true, exitCode: 1 } as unknown as ServiceInfo]]),
    });
    const state = host.querySelector('[title="api exited with code 1"]')!;
    expect(state.textContent).toBe("exit 1");
    expect(state.previousElementSibling?.textContent).toBe("api");
  });

  it("stays inside the window", () => {
    const wrapper = document.createElement("div");
    document.body.appendChild(wrapper);
    wrapper.getBoundingClientRect = () => ({ bottom: 100 }) as DOMRect;
    act(() => root.unmount());
    root = createRoot(wrapper);
    window.innerHeight = 500;
    show();
    const menu = wrapper.firstElementChild as HTMLElement;
    expect(menu.style.maxHeight).toBe("380px");
    window.innerHeight = 300;
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(menu.style.maxHeight).toBe("180px");
    wrapper.remove();
  });
});
