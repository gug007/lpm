// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", async (original) => {
  const all = await original<Record<string, unknown>>();
  return Object.fromEntries(Object.keys(all).map((name) => [name, () => Promise.resolve(null)]));
});
vi.mock("../hooks/useOpenInTargets", async (original) => ({
  ...(await original<object>()),
  useOpenInTargets: () => [],
}));
vi.mock("../platform", async (original) => ({ ...(await original<object>()), isMac: true }));

import { ProjectContextMenu } from "./ProjectContextMenu";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const item = (label: string) =>
  [...document.querySelectorAll<HTMLElement>("button, [role='menuitem']")].find((b) => b.textContent?.startsWith(label));

async function show(projectName: string) {
  const handlers = { onEditConfig: vi.fn(), onClose: vi.fn() };
  const props = {
    x: 0,
    y: 0,
    projectName,
    projectLabel: "shop",
    projectPath: "/shop",
    parentName: null,
    parentLabel: "",
    agents: [],
    services: [],
    groups: [],
    currentGroupId: null,
    customWorkStatuses: [],
    sideBySideItems: [],
    claude: { empty: false, items: { projectName, own: { kind: "main" }, isCopy: false } },
    ...handlers,
  } as unknown as ComponentProps<typeof ProjectContextMenu>;
  await act(async () => root.render(<ProjectContextMenu {...props} />));
  return handlers;
}

it.each(["shop", "peer-0a1b2c3d-shop"])("has Edit Config in its first level, for %s", async (name) => {
  const { onEditConfig, onClose } = await show(name);
  expect(item("Edit Config")!.textContent).toContain("⌘E");
  await act(async () => item("Edit Config")!.click());
  expect(onEditConfig).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
});

it("doesn't repeat it under More", async () => {
  await show("shop");
  await act(async () => item("More")!.click());
  expect([...document.body.textContent!.matchAll(/Edit Config/g)]).toHaveLength(1);
});
