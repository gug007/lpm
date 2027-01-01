// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import type { CommandScope, LpmCommand } from "../../../lpmCommands";
import { useJobSkills } from "./useJobSkills";

const command = (name: string, scope: CommandScope): LpmCommand => ({
  name,
  folder: null,
  description: "",
  body: "",
  scope,
  argumentHint: "",
});
const LISTS = {
  global: { folders: [], commands: [command("explain", "global")] },
  project: { folders: [], commands: [command("fix-ticket", "project")] },
  projectError: null,
};
const asked = vi.hoisted(() => vi.fn());
vi.mock("../../../store/lpmCommands", () => ({
  useLpmCommandLists: (project: string, active: boolean) => (asked(project, active), LISTS),
}));
vi.mock("../../../terminals", () => ({ GLOBAL_TERMINALS_KEY: "__global__" }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function names(project: string | undefined, reader: string | undefined): string[] {
  let found: string[] = [];
  function Probe() {
    found = useJobSkills(true, project, reader).map((c) => c.name);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => root.unmount());
  return found;
}

describe("useJobSkills", () => {
  it("lists the project's skills and the global ones", () => {
    expect(names("web", "web")).toEqual(["fix-ticket", "explain"]);
    expect(asked).toHaveBeenLastCalledWith("web", true);
  });

  it("lists only the global ones for an automation in no single project", () => {
    expect(names(undefined, "web")).toEqual(["explain"]);
    expect(names(undefined, undefined)).toEqual(["explain"]);
    expect(asked).toHaveBeenLastCalledWith("__global__", true);
  });
});
