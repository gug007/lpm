// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn(() => Promise.resolve(null))),
  }));
vi.mock("../../../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn(() => () => {})),
  }));

const disk = vi.hoisted(() => ({ body: {} as Record<string, unknown>, save: vi.fn(async () => "id") }));
vi.mock("../../../jobsConfig", async (orig) => ({
  ...(await orig<typeof import("../../../jobsConfig")>()),
  readJobPayloadFrom: async () => disk.body,
}));
vi.mock("../../../jobsSave", async (orig) => ({
  ...(await orig<typeof import("../../../jobsSave")>()),
  saveJobDraft: disk.save,
}));

import { useAppStore } from "../../../store/app";
import type { ActionInfo, ProjectInfo } from "../../../types";
import { JobEditorModal } from "./JobEditorModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const action = (name: string): ActionInfo => ({
  name,
  label: name,
  cmd: "make",
  confirm: false,
  display: "header",
  type: "",
});
const project = (name: string, actions: ActionInfo[]) =>
  ({ name, root: `/src/${name}`, actions, services: [], isRemote: false }) as unknown as ProjectInfo;
const PROJECTS = [project("web", [action("deploy")]), project("api", [action("migrate")])];

let host: HTMLDivElement;
let root: Root;

const button = (text: string | RegExp) =>
  [...document.body.querySelectorAll("button")].find((b) =>
    typeof text === "string" ? b.textContent === text : text.test(b.textContent ?? ""),
  )!;
const click = (text: string | RegExp) => act(async () => button(text).click());
const save = () => button(/Save changes|Create automation/);
const page = () => document.body.textContent ?? "";
const footer = () => document.body.querySelector("footer")!.textContent;

const show = (editing: boolean) =>
  act(async () =>
    root.render(
      <JobEditorModal
        open
        projects={PROJECTS.map((p) => p.name)}
        actionsFor={(name) => PROJECTS.find((p) => p.name === name)?.actions ?? []}
        editing={editing ? { project: "web", job: { id: "j", valid: false, enabled: true, source: "project" } } : null}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    ),
  );

beforeEach(() => {
  useAppStore.setState({ projects: PROJECTS });
  disk.save.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("JobEditorModal", () => {
  it("opens a saved read-only OpenCode automation to be put right", async () => {
    disk.body = {
      label: "Triage",
      schedule: { at: "09:00" },
      run: { prompt: "Look.", agent: "opencode", access: "read" },
    };
    await show(true);
    expect(footer()).toContain("OpenCode can't run read only.");
    expect(save().disabled).toBe(true);
    await click("Use Full access");
    expect(save().disabled).toBe(false);
  });

  it("names the action that's gone and holds Save until another is picked", async () => {
    disk.body = { label: "Preview", schedule: { at: "09:00" }, run: { action: "deploy-preview" } };
    await show(true);
    expect(page()).toContain(
      "This automation ran “deploy-preview”, which web doesn't have any more. Pick another action.",
    );
    expect(footer()).toContain("Choose an action to run.");
    expect(save().disabled).toBe(true);
    await click("Select an action");
    await click("deploy");
    expect(page()).not.toContain("any more");
    expect(save().disabled).toBe(false);
  });

  it("asks for the action's project first, and doesn't keep the action for another project", async () => {
    await show(false);
    // A new automation focuses its name a moment after it opens.
    await act(() => vi.waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT")));
    await click(/From the project config/);
    expect(page()).toContain("An action belongs to one project. Pick the project, then the action.");
    expect(footer()).toContain("Give this automation a name.");
    await click("Choose a project");
    await click("web");
    expect(document.activeElement?.textContent).toBe("Select an action");
    await click("Select an action");
    await click("deploy");
    expect(document.body.querySelector("[aria-label='Runs in web']")).toBeTruthy();

    await act(async () => document.body.querySelector<HTMLElement>("[aria-label='Runs in web']")!.click());
    await click("api");
    expect(page()).toContain("An action belongs to one project.");
    await click("web");
    expect(page()).toContain("api doesn't have the action “deploy”. Pick another action.");
    expect(page()).not.toContain("This automation ran");
  });
});
