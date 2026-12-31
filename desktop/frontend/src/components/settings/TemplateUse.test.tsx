// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const events = vi.hoisted(() => new Map<string, () => void>());
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: () => void) => {
    events.set(name, cb);
    return () => events.delete(name);
  },
}));
vi.mock("../../../bridge/commands", () => ({}));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import type { TemplateUse } from "../../templateUse";
import { TemplateDeleteDialog } from "./TemplateDeleteDialog";
import type { TemplateCommands } from "./templateCommands";
import { TemplateUseMenu } from "./TemplateUseMenu";

const USED: TemplateUse = {
  global: false,
  projects: [
    { name: "shop", label: "Shop", uses: "config", loses: ["test", "console", "lint"] },
    { name: "docs", label: "docs" },
    { name: "api", label: "api", uses: "repo" },
  ],
};

let container: HTMLDivElement;
let root: Root;
const text = () => document.body.textContent ?? "";
const button = (label: string | RegExp) =>
  [...document.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? b.textContent === label : label.test(b.textContent ?? ""),
  )!;
const click = (label: string | RegExp) => act(async () => button(label).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  events.clear();
});

describe("TemplateUseMenu", () => {
  it("says how many use it and ticks them in a list of every project", async () => {
    const onSet = vi.fn(async () => {});
    await act(async () => root.render(<TemplateUseMenu template="rails" use={USED} onSet={onSet} />));
    await click("Used by 2 projects");
    expect(text()).toContain("Use rails in");
    const rows = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]')];
    expect(rows.map((r) => [r.textContent, r.getAttribute("aria-checked"), r.disabled])).toEqual([
      ["Shop", "true", false],
      ["docs", "false", false],
      ["api.lpm.yml", "true", true],
    ]);
    await click("docs");
    expect(onSet).toHaveBeenLastCalledWith("docs", true);
    await click("Shop");
    expect(onSet).toHaveBeenLastCalledWith("shop", false);
  });
});

describe("TemplateDeleteDialog", () => {
  const onClose = vi.fn();
  const remove = vi.fn(async (_name: string) => {});
  const show = (use: TemplateUse | null) =>
    act(async () =>
      root.render(
        <TemplateDeleteDialog template="rails" commands={{ use: async () => use, remove } as unknown as TemplateCommands} onClose={onClose} />,
      ),
    );
  beforeEach(() => {
    onClose.mockClear();
    remove.mockReset().mockResolvedValue(undefined);
  });

  it("names the projects that lose its actions, and updates them with it", async () => {
    await show(USED);
    expect(text()).toContain("rails is used by 2 projects.");
    expect(text()).toContain("Shoploses test, console, lint");
    expect(text()).toContain("The .lpm.yml in api names it too, and stays as it is.");
    await click("Delete and update 1 project");
    expect(remove).toHaveBeenCalledWith("rails");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("says when no project uses it", async () => {
    await show({ global: false, projects: [{ name: "docs", label: "docs" }] });
    expect(text()).toContain("No project uses rails.");
    expect(button("Delete").disabled).toBe(false);
  });

  it("stays open with whose config held it back", async () => {
    remove.mockRejectedValueOnce("Shop's config couldn't be changed, so the template is still there.");
    await show(USED);
    await click(/^Delete and/);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Shop's config couldn't be changed");
  });

  it("still deletes on a machine that can't say who uses it", async () => {
    await show(null);
    expect(text()).toContain("Projects that use it lose the actions it adds.");
    await click("Delete");
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
