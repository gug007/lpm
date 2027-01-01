// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ActionInfo, ZoneInfo } from "../../types";

const findActionSource = vi.fn(async () => "project" as const);
const readActionPayload = vi.fn(async () => ({
  cmd: "echo hello-world",
  env: { FOO: "bar" },
}));
const replaceAction = vi.fn(async () => {});
const updatePlacementNote = vi.fn(async () => false);

vi.mock("../../actionConfig", () => ({
  appendActionToLayer: vi.fn(),
  findActionSource: (...args: unknown[]) => findActionSource(...(args as [])),
  mergeActionPayload: (base: Record<string, unknown> | null) => ({ ...(base ?? {}) }),
  moveAction: vi.fn(),
  readActionPayload: (...args: unknown[]) => readActionPayload(...(args as [])),
  replaceAction: (...args: unknown[]) => replaceAction(...(args as [])),
  replaceActionPayload: vi.fn(),
  updatePlacementNote: (...args: unknown[]) => updatePlacementNote(...(args as [])),
}));

vi.mock("../MonacoEditor", () => ({
  MonacoEditor: ({ value }: { value: string }) => (
    <div data-testid="editor-value">{value}</div>
  ),
}));

vi.mock("./useProjectSuggestions", () => ({
  useProjectSuggestions: () => [],
}));

vi.mock("./AIActionModal", () => ({
  AIActionModal: () => null,
}));

// InputComposer transitively initializes the Tauri window bridge at import
// time, which doesn't exist under vitest.
vi.mock("../InputComposer", () => ({
  InputComposer: () => <div data-testid="prompt-composer" />,
}));

vi.mock("../../notifications/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("../../store/settings", () => ({
  useSettingsStore: () => ({}),
  getSettings: () => ({}),
}));

const { ActionWizard } = await import("./ActionWizard");

function makeEditing(name = "deploy"): ActionInfo {
  return {
    name,
    label: "Deploy",
    cmd: "echo hello-world",
    type: "terminal",
    children: [],
  } as unknown as ActionInfo;
}

const baseProps = {
  open: true,
  projectName: "demo",
  projectRoot: "/tmp/demo",
  isRemote: false,
  nextPosition: 1,
  actions: [],
  onClose: vi.fn(),
  onSaved: vi.fn(),
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem("lpm.actionWizard.mode", "editor");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

async function render(props: Record<string, unknown>) {
  const merged = { ...baseProps, ...props } as ComponentProps<typeof ActionWizard>;
  await act(async () => {
    root.render(<ActionWizard {...merged} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function setValue(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function commandField() {
  return document.querySelector<HTMLTextAreaElement>(
    'textarea[placeholder="npm run dev"]',
  )!;
}

describe("ActionWizard questions", () => {
  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "form");
  });

  it("shows a saved question and the command it fills in", async () => {
    const editing = {
      name: "deploy",
      label: "Deploy",
      cmd: "./deploy.sh --env {{env}}",
      type: "once",
      inputs: [
        {
          key: "env",
          label: "Environment",
          type: "radio",
          required: true,
          placeholder: "",
          default: "staging",
          persist: true,
          options: [
            { label: "staging", value: "staging" },
            { label: "production", value: "production" },
          ],
        },
      ],
    } as unknown as ActionInfo;

    await render({ editing, existingActionKeys: ["deploy"] });

    expect(document.body.textContent).toContain("Before running, ask");
    expect(
      document.querySelector<HTMLInputElement>(
        'input[placeholder="What to ask for"]',
      )?.value,
    ).toBe("Environment");
    expect(document.body.textContent).toContain("{{env}}");
    // The "Runs" line resolves the token to the value the dialog starts on.
    expect(document.body.textContent).toContain("./deploy.sh --env ");
    expect(document.body.textContent).toContain("staging");
  });

  it("creates a question when a token is typed into the command", async () => {
    await render({ existingActionKeys: [] });

    await act(async () => {
      setValue(
        document.querySelector<HTMLInputElement>(
          'input[placeholder="Run tests"]',
        )!,
        "Deploy",
      );
    });
    await act(async () => {
      setValue(commandField(), "./deploy.sh --env {{env}}");
    });

    expect(document.body.textContent).toContain("Before running, ask");
    expect(document.body.textContent).toContain("{{env}}");
  });

  it("adds a token to the command when a question is added", async () => {
    await render({ existingActionKeys: [] });

    await act(async () => {
      setValue(
        document.querySelector<HTMLInputElement>(
          'input[placeholder="Run tests"]',
        )!,
        "Deploy",
      );
    });
    await act(async () => {
      setValue(commandField(), "./deploy.sh");
    });

    const add = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Ask for a value"),
    )!;
    await act(async () => {
      add.click();
    });

    expect(commandField().value).toBe("./deploy.sh {{value}}");
  });
});

describe("ActionWizard edit-mode editor seeding", () => {
  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "editor");
  });

  it("shows the action payload in the editor once the read resolves", async () => {
    const editing = makeEditing();
    await render({ editing, existingActionKeys: ["deploy"] });
    expect(document.body.textContent).toContain("echo hello-world");
  });

  it("keeps the editor populated when existingActionKeys gets a new identity", async () => {
    const editing = makeEditing();
    await render({ editing, existingActionKeys: ["deploy"] });
    expect(document.body.textContent).toContain("echo hello-world");

    await render({ editing, existingActionKeys: ["deploy"] });
    expect(document.body.textContent).toContain("echo hello-world");
    expect(document.body.textContent).not.toContain("Loading action");
  });

  it("keeps the resolved config layer after a background refresh", async () => {
    const editing = makeEditing();
    await render({ editing, existingActionKeys: ["deploy"] });
    expect(document.body.textContent).toContain("Saves for just me, in demo");

    await render({ editing, existingActionKeys: ["deploy"] });
    expect(document.body.textContent).toContain("Saves for just me, in demo");
    expect(document.body.textContent).not.toContain("Locating config");
  });
});

describe("ActionWizard placement of a new action", () => {
  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "editor");
  });

  it("starts in the footer when opened from the footer", async () => {
    await render({ initialDisplay: "footer", nextPosition: 7, existingActionKeys: [] });
    const yaml = document.querySelector('[data-testid="editor-value"]')?.textContent ?? "";
    expect(yaml).toContain("display: footer");
    expect(yaml).toContain("position: 7");
  });

  it("starts in the header otherwise", async () => {
    await render({ existingActionKeys: [] });
    expect(document.querySelector('[data-testid="editor-value"]')?.textContent).toContain("display: header");
  });
});

describe("ActionWizard placement in a zone's layers", () => {
  const zones: ZoneInfo[] = [
    {
      name: "build",
      label: "Build",
      rows: 2,
      source: "project",
      layers: [
        { name: "web", label: "Web" },
        { name: "mobile", label: "Mobile" },
      ],
    },
  ];
  const editing = { ...makeEditing(), display: "build", layer: "web" } as ActionInfo;

  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "form");
  });

  const buttonNamed = (text: string) =>
    [...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === text)!;

  async function click(text: string) {
    await act(async () => {
      buttonNamed(text).click();
    });
  }

  async function save() {
    await click("Save changes⌘↵");
    await act(async () => {
      await Promise.resolve();
    });
    expect(replaceAction).toHaveBeenCalledTimes(1);
    const [, key, patch] = replaceAction.mock.calls[0] as unknown as [string, string, { set: Record<string, unknown>; remove: string[] }];
    expect(key).toBe("deploy");
    return patch;
  }

  it("leaves display and layer alone when placement wasn't touched", async () => {
    await render({ editing, zones, existingActionKeys: ["deploy"] });
    expect(buttonNamed("Build › Web").getAttribute("aria-pressed")).toBe("true");

    const patch = await save();

    expect(patch.set).not.toHaveProperty("display");
    expect(patch.set).not.toHaveProperty("layer");
    expect(patch.remove).not.toContain("display");
    expect(patch.remove).not.toContain("layer");
  });

  it("leaves an option the type its button gives it", async () => {
    await render({ editing: { ...editing, menuType: "terminal" }, zones, existingActionKeys: ["deploy"] });
    const patch = await save();
    expect(patch.set).not.toHaveProperty("type");
  });

  it("writes an option's type when it isn't its button's", async () => {
    await render({ editing: { ...editing, menuType: "background" }, zones, existingActionKeys: ["deploy"] });
    expect((await save()).set.type).toBe("terminal");
  });

  it("writes the zone and the layer when another layer is picked", async () => {
    await render({ editing, zones, existingActionKeys: ["deploy"] });
    await click("Build › Mobile");

    const patch = await save();

    expect(patch.set).toMatchObject({ display: "build", layer: "mobile" });
    expect(patch.remove).not.toContain("layer");
  });

  it("removes the layer when the header is picked", async () => {
    await render({ editing, zones, existingActionKeys: ["deploy"] });
    await click("Header");

    const patch = await save();

    expect(patch.set.display).toBe("header");
    expect(patch.set).not.toHaveProperty("layer");
    expect(patch.remove).toContain("layer");
  });

  it("puts the zone and the layer into the project file's placement note", async () => {
    updatePlacementNote.mockResolvedValueOnce(true);
    await render({ editing, zones, existingActionKeys: ["deploy"] });
    await click("Build › Mobile");

    const patch = await save();

    expect(updatePlacementNote).toHaveBeenCalledWith("demo", "deploy", "build", "mobile");
    expect(patch.set).not.toHaveProperty("display");
    expect(patch.set).not.toHaveProperty("layer");
  });
});

describe("ActionWizard with a repo's .lpm.yml waiting", () => {
  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "form");
  });

  async function click(start: string) {
    const button = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.trim().startsWith(start),
    )!;
    await act(async () => {
      button.click();
    });
  }

  async function save(editing: ActionInfo, moveTo?: string) {
    await render({ editing, existingActionKeys: ["deploy"] });
    if (moveTo) {
      await click("Saves for");
      await click(moveTo);
    }
    await click("Save changes");
    await act(async () => {
      await Promise.resolve();
    });
    return replaceAction.mock.calls[0] as unknown as [
      string,
      string,
      { set: Record<string, unknown>; remove: string[] },
      boolean | undefined,
    ];
  }

  it("keeps a shortcut that waits to be allowed", async () => {
    const [, , patch] = await save({ ...makeEditing(), configShortcut: "cmd+shift+b" });
    expect(patch.set.shortcut).toBe("cmd+shift+b");
    expect(patch.remove).not.toContain("shortcut");
  });

  it("edits the user's own action and not the repo's", async () => {
    const [, , , repoWaits] = await save({ ...makeEditing(), repoWaits: true });
    expect(repoWaits).toBe(true);
    expect(findActionSource).toHaveBeenCalledWith("demo", "deploy", true);
    expect(readActionPayload).toHaveBeenCalledWith("demo", "deploy", true);
  });

  it("keeps the edits of an action moved into the repo's file", async () => {
    const waiting = { ...makeEditing(), repoWaits: true };
    expect((await save(waiting, "Everyone on demo"))[3]).toBe(false);
    replaceAction.mockClear();
    expect((await save(waiting, "All my projects"))[3]).toBe(true);
  });
});

describe("ActionWizard menu options", () => {
  const field = (placeholder: string, at: number) =>
    container.ownerDocument.querySelectorAll<HTMLInputElement>(`input[placeholder="${placeholder}"]`)[at];
  const button = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
  const click = (text: string) => act(async () => button(text).click());
  const type = (placeholder: string, at: number, value: string) =>
    act(async () => setValue(field(placeholder, at), value));
  const leave = (at: number) =>
    act(async () => void field("Label", at).dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
  const flag = () => document.querySelector('[role="status"]')?.textContent ?? "";

  async function menu() {
    localStorage.setItem("lpm.actionWizard.mode", "form");
    await render({ editing: null });
    await act(async () => setValue(document.querySelector<HTMLInputElement>('input[placeholder^="e.g."], input[type="text"], input')!, "Deploy"));
    await click("Best for most actions");
    await click("Dropdown menu");
    await type("Label", 0, "Production");
    await type("Command", 0, "./deploy.sh production");
    await click("Add menu option");
  }

  it("waits for a named option's command, and says which", async () => {
    await menu();
    expect(button("Create action").disabled).toBe(false);
    await type("Label", 1, "Staging");
    expect(flag()).toBe("");
    expect(document.body.textContent).toContain("Staging needs a command");
    expect(button("Create action").disabled).toBe(true);
    await leave(1);
    expect(flag()).toBe("Say what Staging runs, or remove it");
    expect(document.body.textContent).toContain("menu of 1 command");
    await type("Command", 1, "./deploy.sh staging");
    expect(flag()).toBe("");
    expect(button("Create action").disabled).toBe(false);
    expect(document.body.textContent).toContain("menu of 2 commands");
  });

  it("ignores a row left empty", async () => {
    await menu();
    await leave(1);
    expect(flag()).toBe("");
    expect(button("Create action").disabled).toBe(false);
  });
});

describe("closing the ActionWizard", () => {
  beforeEach(() => {
    localStorage.setItem("lpm.actionWizard.mode", "form");
  });

  const button = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const press = (text: string) => act(async () => button(text).click());
  const escape = () =>
    act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
  const retype = (value: string) => act(async () => setValue(commandField(), value));

  it("offers to save what changed, and closes once saved", async () => {
    await render({ editing: makeEditing(), existingActionKeys: ["deploy"] });
    await retype("echo bye");
    await escape();
    expect(document.body.textContent).toContain("Save your changes to Deploy?");
    await press("Save");
    expect(replaceAction).toHaveBeenCalledTimes(1);
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open when saving fails", async () => {
    replaceAction.mockRejectedValueOnce(new Error("Can't write the config"));
    await render({ editing: makeEditing(), existingActionKeys: ["deploy"] });
    await retype("echo bye");
    await escape();
    await press("Save");
    expect(baseProps.onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Save your changes to Deploy?");
    expect(commandField().value).toBe("echo bye");
  });

  it("leaves Save out while a field is wrong, and names it", async () => {
    await render({ editing: makeEditing(), existingActionKeys: ["deploy"] });
    await retype("");
    await escape();
    expect(document.body.textContent).toContain("They can't be saved yet. Command is required.");
    expect(button("Save")).toBeUndefined();
    await press("Discard");
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("asks nothing when nothing changed", async () => {
    await render({ editing: makeEditing(), existingActionKeys: ["deploy"] });
    await escape();
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });
});
