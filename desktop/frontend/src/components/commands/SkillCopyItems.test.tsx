// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LpmCommand, LpmCommandLists } from "../../lpmCommands";

const names = vi.hoisted(() => ({ byProject: {} as Record<string, ReadonlySet<string> | undefined> }));
vi.mock("./useProjectSkillNames", () => ({ useProjectSkillNames: () => names.byProject }));
const app = vi.hoisted(() => ({ projects: [] as { name: string }[] }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => app } }));

import { SkillCopyItems } from "./SkillCopyItems";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cmd = (name: string): LpmCommand => ({ name, scope: "project", folder: null, body: "", description: "", argumentHint: "" });
const LISTS: LpmCommandLists = {
  project: { folders: [], commands: [cmd("ship"), cmd("test")] },
  global: { folders: [], commands: [] },
  projectError: null,
};

let host: HTMLDivElement;
let root: Root;
const onCopy = vi.fn();
const rows = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const row = (text: string) => rows().find((b) => b.textContent?.startsWith(text))!;

function show(targets: LpmCommand[]) {
  act(() => root.render(<SkillCopyItems targets={targets} lists={LISTS} projectName="app" onCopy={onCopy} />));
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  onCopy.mockReset();
  app.projects = [{ name: "app" }, { name: "site" }, { name: "api" }];
  names.byProject = { site: new Set(["ship"]), api: new Set() };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Copy to", () => {
  it("offers Global and every other project, and not one that has the name", () => {
    show([cmd("ship")]);
    expect(rows().map((b) => b.textContent)).toEqual(["Global", "siteAlready there", "api"]);
    expect(row("site").disabled).toBe(true);
    act(() => row("api").click());
    expect(onCopy).toHaveBeenCalledWith({ scope: "project", project: "api" });
    act(() => row("Global").click());
    expect(onCopy).toHaveBeenLastCalledWith({ scope: "global" });
  });

  it("still takes several skills where only some are there", () => {
    show([cmd("ship"), cmd("test")]);
    expect(row("site").textContent).toBe("site1 already there");
    expect(row("site").disabled).toBe(false);
  });

  it("finds a project by name once there are many", () => {
    expect(host.querySelector("input")).toBeNull();
    app.projects = [{ name: "app" }, ...Array.from({ length: 9 }, (_, i) => ({ name: `p${i}` }))];
    show([cmd("ship")]);
    const find = host.querySelector<HTMLInputElement>("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(find, "P7");
      find.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(rows().map((b) => b.textContent)).toEqual(["Global", "p7"]);
  });
});
