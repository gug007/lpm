// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StartItem } from "../../types";

const mocks = vi.hoisted(() => ({ check: vi.fn(), fix: vi.fn(), queue: vi.fn(), open: vi.fn(), error: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../../bridge/commands", () => ({ CheckStart: mocks.check, FixStartItem: mocks.fix }));
vi.mock("../../notifications/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ queueSpawnTask: mocks.queue }) } }));
vi.mock("../../store/fileViewer", () => ({ openFileViewer: mocks.open }));

import { startedWithout } from "../../startAnyway";
import { useStartCheck } from "../../store/startCheck";
import { StartCheckBar } from "./StartCheckBar";

const base = { detail: "web needs them to run.", started: false };
const PACKAGES: StartItem = {
  ...base,
  id: "packages:web",
  kind: "packages",
  title: "Packages aren't installed in web",
  action: "Install",
  command: "npm install",
};
const ENV: StartItem = { ...base, id: "env:.env", kind: "env", title: "There's no .env file", action: "Create .env", command: null };
const TOOL: StartItem = { ...base, id: "tool:uv", kind: "tool", title: "uv isn't installed", action: null, command: null };

let container: HTMLDivElement;
let root: Root;
const start = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of [...Object.values(mocks), start]) mock.mockReset();
  useStartCheck.setState({ held: {} });
  localStorage.clear();
  vi.useRealTimers();
});

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);
const press = (text: string) => act(async () => button(text)!.click());

async function show(items: StartItem[], props: { running?: boolean; visible?: boolean } = {}) {
  useStartCheck.getState().hold("portal", { profile: "dev", items });
  await act(async () =>
    root.render(
      <StartCheckBar
        projectName="portal"
        projectLabel="Portal"
        projectRoot="/work/portal"
        running={props.running ?? false}
        visible={props.visible ?? true}
        onStart={start}
      />,
    ),
  );
}

describe("StartCheckBar", () => {
  it("lists what's missing and only offers to fix what it can", async () => {
    await show([PACKAGES, TOOL]);
    expect(container.textContent).toContain("2 things to sort out before Portal can start");
    expect(container.textContent).toContain("uv isn't installed");
    expect([...container.querySelectorAll("li button")].map((b) => b.textContent)).toEqual(["Install"]);
  });

  it("runs the fix in a tab in its folder, and offers the start once it's done", async () => {
    await show([PACKAGES]);
    expect(container.textContent).toContain("1 thing to sort out before Portal can start");
    mocks.fix.mockResolvedValue({ command: "npm install", cwd: "web", open: null });
    mocks.check.mockResolvedValue([{ ...PACKAGES, started: true }]);
    await press("Install");
    expect(mocks.fix).toHaveBeenCalledWith("portal", "dev", "packages:web");
    expect(mocks.queue).toHaveBeenCalledWith("portal", { kind: "command", command: "npm install", cwd: "web" });
    expect(button("Run again")).toBeDefined();

    mocks.check.mockResolvedValue([]);
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(container.textContent).toContain("Portal is ready to start");
    expect(start).not.toHaveBeenCalled();
    await press("Start");
    expect(start).toHaveBeenCalledWith("dev");
    expect(startedWithout("portal")).toEqual([]);
  });

  it("opens the env file it made", async () => {
    await show([ENV]);
    mocks.fix.mockResolvedValue({ command: null, cwd: null, open: ".env" });
    mocks.check.mockResolvedValue([]);
    await press("Create .env");
    expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({ absPath: "/work/portal/.env" }));
    expect(mocks.queue).not.toHaveBeenCalled();
  });

  it("remembers what it was started without", async () => {
    await show([PACKAGES, TOOL]);
    await press("Start anyway");
    expect(start).toHaveBeenCalledWith("dev");
    expect(startedWithout("portal")).toEqual(["packages:web", "tool:uv"]);
    expect(startedWithout("other")).toEqual([]);
  });

  it("keeps the list when a later look can't tell", async () => {
    await show([TOOL]);
    mocks.check.mockResolvedValue(null);
    await press("Check again");
    expect(container.textContent).toContain("uv isn't installed");
  });

  it("looks again only while it's on screen, and goes once the project runs", async () => {
    await show([TOOL], { visible: false });
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(mocks.check).not.toHaveBeenCalled();
    await show([TOOL], { running: true });
    expect(container.textContent).toBe("");
  });

  it("can be dismissed", async () => {
    await show([TOOL]);
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Dismiss"]')!.click());
    expect(container.textContent).toBe("");
  });
});
