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
        allEnded={false}
        started={new Map()}
        onRestart={noop}
        onStop={noop}
        onClose={noop}
        onPickProfile={pick}
        onToggleService={noop}
        onShowService={noop}
        onAddService={noop}
        onAddProfile={noop}
        onEditService={noop}
        onEditProfile={noop}
        {...props}
      />,
    ),
  );
const startedAs = (...list: Partial<ServiceInfo>[]) => new Map(list.map((s) => [s.name!, { port: 0, ...s } as ServiceInfo]));
const glyphOf = (name: string) => row(name)!.querySelector('[role="img"]')?.getAttribute("aria-label");
const textOf = (el: Element) => (el.textContent ?? "").replace(el.querySelector("svg title")?.textContent ?? "", "");
const row = (name: string) => [...host.querySelectorAll("button")].find((b) => textOf(b).startsWith(name));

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
      started: startedAs({ name: "api", exited: true, exitCode: 1 }),
    });
    const state = host.querySelector('span[title="api exited with code 1"]:not([role])')!;
    expect(state.textContent).toBe("exit 1");
    expect(state.previousElementSibling?.textContent).toBe("api");
  });

  it("opens a running service's output from its row and stops it from the square", () => {
    const toggle = vi.fn();
    const showOutput = vi.fn();
    show({ running: true, started: startedAs({ name: "api" }), onToggleService: toggle, onShowService: showOutput });
    const api = row("api")!;
    expect(api.textContent).toContain("Show output");
    act(() => api.click());
    expect(showOutput).toHaveBeenCalledWith("api");
    expect(toggle).not.toHaveBeenCalled();
    act(() => api.parentElement!.querySelector<HTMLElement>('[aria-label="Stop"]')!.click());
    expect(toggle).toHaveBeenCalledWith("api");
  });

  it("starts a stopped service and runs a crashed one again from its row", () => {
    const toggle = vi.fn();
    show({ running: true, started: startedAs({ name: "api", exited: true, exitCode: 1 }), onToggleService: toggle });
    act(() => row("web")!.click());
    act(() => row("api")!.click());
    expect(toggle.mock.calls).toEqual([["web"], ["api"]]);
  });

  it("shows a service held by its ready checks as its tab does, and the profile green only once all are up", () => {
    const both = [{ name: "full", services: ["api", "web"] }];
    const props = { running: true, activeProfile: "full", profiles: both, offersEveryService: false };
    show({
      ...props,
      started: startedAs({ name: "api", readiness: "starting" }, { name: "web", readiness: "waiting", waitingFor: ["api"] }),
    });
    expect(row("api")!.textContent).toContain("starting");
    expect(row("web")!.textContent).toContain("waiting for api");
    expect(glyphOf("full")).toBe("Starting");
    show({ ...props, started: startedAs({ name: "api", readiness: "notReady" }, { name: "web" }) });
    expect(row("api")!.textContent).toContain("not ready");
    expect(glyphOf("full")).toBe("A service isn't ready");
    show({ ...props, started: startedAs({ name: "api" }, { name: "web" }) });
    expect(glyphOf("api")).toBe("Running");
    expect(glyphOf("full")).toBe("Running");
  });

  it("offers Stop once everything has ended, since the button restarts then", () => {
    const stop = vi.fn();
    show({ running: true, allEnded: true, started: startedAs({ name: "api", exited: true, exitCode: 1 }), onStop: stop });
    expect(row("Restart")).toBeUndefined();
    act(() => row("Stop")!.click());
    expect(stop).toHaveBeenCalledTimes(1);
    show({ running: true, started: startedAs({ name: "api" }) });
    expect(row("Restart")).toBeDefined();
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
