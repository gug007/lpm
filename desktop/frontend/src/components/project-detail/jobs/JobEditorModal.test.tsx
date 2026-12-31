// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const agents = vi.hoisted(() => ({ found: null as Record<string, boolean> | null }));
vi.mock("../../../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) =>
      prop === "then"
        ? undefined
        : vi.fn(() => Promise.resolve(prop === "CheckAICLIs" ? agents.found : null)),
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

const show = (editing: boolean, source: "project" | "global" = "project") =>
  act(async () =>
    root.render(
      <JobEditorModal
        open
        projects={PROJECTS.map((p) => p.name)}
        actionsFor={(name) => PROJECTS.find((p) => p.name === name)?.actions ?? []}
        editing={editing ? { project: "web", job: { id: "j", valid: false, enabled: true, source } } : null}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    ),
  );

beforeEach(() => {
  useAppStore.setState({ projects: PROJECTS });
  disk.save.mockClear();
  agents.found = null;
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

  it("marks the agents this computer doesn't have, and says so of the one picked", async () => {
    agents.found = { claude: true, codex: true, gemini: false, opencode: true };
    disk.body = { label: "Triage", schedule: { at: "09:00" }, run: { prompt: "Look." } };
    await show(true);
    expect(page()).not.toContain("installed");
    await click("Default · Claude Code");
    expect(page().match(/Not installed/g)).toHaveLength(1);
    const inGemini = [...document.body.querySelectorAll("div")]
      .find((d) => d.firstElementChild?.textContent === "GeminiNot installed")!
      .querySelector("button")!;
    expect(inGemini.className).toContain("opacity-45");
    await act(async () => inGemini.click());
    expect(page()).toMatch(/Gemini isn't installed on this (Mac|computer), so its runs can't start\./);
    expect(save().disabled).toBe(false);
  });

  it("changes an automation set to every project to picked ones", async () => {
    disk.body = { label: "Triage", schedule: { at: "09:00" }, run: { prompt: "Look." } };
    await show(true, "global");
    await act(async () => document.body.querySelector<HTMLElement>("[aria-label='Runs in Every project']")!.click());
    await click("web");
    await act(async () => save().click());
    expect(disk.save).toHaveBeenCalledWith(
      expect.objectContaining({ targets: ["web"], everyProject: false }),
      expect.objectContaining({ source: "global" }),
      expect.anything(),
      undefined,
    );
  });

  it("says an event is heard from any project until one is picked", async () => {
    await show(false);
    await act(() => vi.waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT")));
    const anywhere = "It starts for any of your projects, and runs in your home folder.";
    await click("Event");
    expect(page()).toContain(anywhere);
    await click("CI fails");
    await click("An agent finishes");
    expect(document.body.querySelector("[aria-label='In']")!.textContent).toBe("Any project");
    await click("Pick a project");
    await click("web");
    expect(page()).not.toContain(anywhere);
    expect(document.body.querySelector("[aria-label='In']")!.textContent).toBe("This project");
    // Unpicked in the menu, closed, and asked for again.
    const options = [...document.body.querySelectorAll("button")].filter((b) => b.textContent === "web");
    await act(async () => options[options.length - 1].click());
    await act(async () => document.body.querySelector<HTMLElement>("[aria-label='Runs in Standalone']")!.click());
    expect(page()).not.toContain("With none picked it runs standalone");
    await click("Pick a project");
    expect(page()).toContain("With none picked it runs standalone");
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

  it("offers Save when closed with changes, and says what's wrong when it can't be", async () => {
    disk.body = { label: "Triage", schedule: { at: "09:00" }, run: { action: "gone" } };
    await show(true);
    const escape = () =>
      act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
    const retitle = (value: string) =>
      act(async () => {
        const field = [...document.body.querySelectorAll("input")].find((i) => i.value)!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await retitle("Triage inbox");
    await escape();
    expect(page()).toContain("They can't be saved yet. Choose an action to run.");
    await act(async () => [...document.body.querySelectorAll("button")].filter((b) => b.textContent === "Cancel").at(-1)!.click());
    await click("Select an action");
    await click("deploy");
    await escape();
    expect(page()).toMatch(/Save your changes to .+\?If you don't, they're lost\./);
    await click("Save");
    expect(disk.save).toHaveBeenCalledTimes(1);
  });
});
