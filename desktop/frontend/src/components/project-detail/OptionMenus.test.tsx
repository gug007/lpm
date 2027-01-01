// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionInfo, ActionsLayout, ProjectInfo } from "../../types";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
const deleteOption = vi.hoisted(() => vi.fn(async () => async () => {}));
vi.mock("../../optionConfig", () => ({ deleteOption }));

import { OptionMenus } from "./OptionMenus";

const action = (name: string, label: string, over: Partial<ActionInfo> = {}) =>
  ({ name, label, cmd: "x", confirm: false, display: "header", type: "", ...over }) as ActionInfo;

const tests = action("test", "Run Tests", {
  cwd: "web",
  type: "terminal",
  children: [
    action("test:watch", "Watch", { cwd: "web" }),
    action("test:cov", "Coverage", { cwd: "api" }),
  ],
});
const menuOnly = action("deploy", "Deploy", { cmd: "", children: [action("deploy:prod", "Production")] });
const layout = { header: ["lint", "test", "deploy"], footer: [], zones: {} } as unknown as ActionsLayout;

let host: HTMLDivElement;
let root: Root;
const on = { onStructural: vi.fn(), onEdit: vi.fn(), onChanged: vi.fn(), onClose: vi.fn() };
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

const open = (path: string) =>
  act(async () =>
    root.render(
      <OptionMenus
        menu={{ x: 0, y: 0, path }}
        project={{ name: "shop", actions: [action("lint", "Lint"), tests, menuOnly] } as unknown as ProjectInfo}
        layout={layout}
        {...on}
      />,
    ),
  );
const buttons = () => [...document.querySelectorAll("button")];
const press = (label: string) =>
  act(async () => buttons().filter((b) => b.textContent === label).at(-1)!.click());

describe("OptionMenus", () => {
  it("names the option in its menu", async () => {
    await open("test:watch");
    expect(buttons().map((b) => b.textContent)).toEqual(["Edit “Watch”", "Make it a button", "Delete “Watch”"]);
  });

  it("edits the option with what is its own, not what its button gives it", async () => {
    await open("test:watch");
    await press("Edit “Watch”");
    expect(on.onEdit).toHaveBeenLastCalledWith(expect.objectContaining({ name: "test:watch", cwd: "", menuType: "terminal" }));
    await open("test:cov");
    await press("Edit “Coverage”");
    expect(on.onEdit).toHaveBeenLastCalledWith(expect.objectContaining({ name: "test:cov", cwd: "api" }));
  });

  it("makes it a button right beside the one it was in", async () => {
    await open("test:watch");
    await press("Make it a button");
    expect(on.onStructural).toHaveBeenCalledWith({
      kind: "extractToTop",
      parent: "test",
      child: "watch",
      group: "header",
      index: 2,
    });
  });

  it("deletes that option only, after asking", async () => {
    await open("test:watch");
    await press("Delete “Watch”");
    expect(deleteOption).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Remove Watch from the Run Tests menu. Its other options stay.");
    await press("Delete");
    expect(deleteOption).toHaveBeenCalledWith("shop", "test:watch", undefined);
    expect(on.onChanged).toHaveBeenCalled();
  });

  it("says what the last option takes with it", async () => {
    await open("deploy:prod");
    await press("Delete “Production”");
    expect(document.body.textContent).toContain("so the Deploy button goes too");
  });
});
