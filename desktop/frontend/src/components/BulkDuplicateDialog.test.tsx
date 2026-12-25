// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const never = vi.hoisted(() => () => new Promise(() => {}));
vi.mock("../../bridge/commands", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : never) }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : () => () => {}) }));

import type { ProjectInfo } from "../types";
import { useAppStore } from "../store/app";
import { BulkDuplicateDialog, type BulkDuplicateOptions, type DuplicatePromptSeed } from "./BulkDuplicateDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = {
  name: "shop",
  root: "/src/shop",
  actions: [
    { name: "claude", label: "Claude", cmd: "claude" },
    { name: "codex", label: "Codex", cmd: "codex" },
    { name: "tests", label: "Run Tests", cmd: "npm test" },
  ],
} as unknown as ProjectInfo;
const seed: DuplicatePromptSeed = {
  prompt: { text: "Add dark mode", images: [], pending: false },
  count: 2,
  actionName: "claude",
};

let host: HTMLDivElement;
let root: Root;
const confirmed = vi.fn<(count: number, opts: BulkDuplicateOptions) => void>();

const render = (props: Partial<Parameters<typeof BulkDuplicateDialog>[0]> = {}) =>
  act(async () =>
    root.render(
      <BulkDuplicateDialog
        open
        project={project}
        mode="copy"
        folderNames={[]}
        onCancel={() => {}}
        onConfirm={confirmed}
        {...props}
      />,
    ),
  );
const all = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];
const labels = () => all<HTMLInputElement>('input[placeholder="Auto-named"]');
const editors = () => all<HTMLElement>('[role="textbox"]');
const button = (text: string) => all<HTMLButtonElement>("button").find((b) => b.textContent?.trim().startsWith(text))!;
const count = () => document.querySelector<HTMLInputElement>('input[aria-label^="Number of"]')!;
const click = (el: HTMLElement) => act(async () => el.click());
const type = (el: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const write = (el: HTMLElement, value: string) =>
  act(async () => {
    el.textContent = value;
    el.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
const confirm = async (text: string) => {
  await click(button(text));
  return confirmed.mock.calls[0][1];
};

beforeEach(() => {
  confirmed.mockReset();
  useAppStore.setState({ projects: [project] });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the label on opening", () => {
  const selected = (el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!);

  it("has its random ending selected, each time the dialog opens", async () => {
    await render({ open: false });
    for (let i = 0; i < 2; i++) {
      await render({ open: true });
      const [label] = labels();
      expect(label.value).toMatch(/^shop-[A-Za-z0-9]{6}$/);
      expect(document.activeElement).toBe(label);
      expect(selected(label)).toBe(label.value.slice("shop-".length));
      await render({ open: false });
    }
  });

  it("is the first copy's when there are several", async () => {
    await render({ seed });
    expect(labels()).toHaveLength(2);
    expect(document.activeElement).toBe(labels()[0]);
    expect(selected(labels()[0])).toHaveLength(6);
  });
});

describe("the number of copies", () => {
  it("can be emptied and typed, keeping the keyboard in it", async () => {
    await render();
    act(() => count().focus());
    await type(count(), "");
    expect(count().value).toBe("");
    expect(labels()).toHaveLength(1);
    await type(count(), "3");
    expect(labels()).toHaveLength(3);
    expect(document.activeElement).toBe(count());
  });

  it("goes back to the last good number when it's left empty or out of range", async () => {
    await render({ seed });
    act(() => count().focus());
    for (const typed of ["", "1"]) {
      await type(count(), typed);
      expect(labels()).toHaveLength(2);
    }
    act(() => count().blur());
    expect(count().value).toBe("3");
    await type(count(), "999");
    expect(count().value).toBe("51");
  });

  it("keeps what was typed for the copies a smaller number leaves out", async () => {
    await render({ seed });
    await type(labels()[1], "login fix");
    await type(count(), "2");
    expect(labels()).toHaveLength(1);
    await type(count(), "3");
    expect(labels()[1].value).toBe("login fix");
  });
});

describe("a copy with its own run", () => {
  const openOwn = async (action: string) => {
    await render({ seed });
    await click(all<HTMLButtonElement>('button[title^="Run on this copy"]')[1]);
    await click(button("Action"));
    await click(all<HTMLButtonElement>("button").find((b) => b.textContent === "Claude")!);
    await click(all<HTMLButtonElement>("button").filter((b) => b.textContent === action).at(-1)!);
  };

  it("has the shared prompt until its own is edited", async () => {
    await openOwn("Codex");
    expect(editors()).toHaveLength(1);
    expect(editors()[0].textContent).toBe("Add dark mode");
    expect(document.body.textContent).toContain("Same prompt as the other runs.");

    await click(document.querySelector<HTMLButtonElement>('button[title="Edit the prompt"]')!);
    await write(editors()[1], "Add dark mode and a test");
    expect(editors()[0].textContent).toBe("Add dark mode and a test");

    await write(editors()[0], "Only the toggle");
    expect(document.body.textContent).not.toContain("Same prompt as the other runs.");
    expect(document.body.textContent).toContain("Prompt for 2 of 3 runs");
    await write(editors()[1], "Add dark mode, then stop");
    expect(editors()[0].textContent).toBe("Only the toggle");

    const opts = await confirm("Run 3 in parallel");
    expect(opts.prompt?.text).toBe("Add dark mode, then stop");
    expect(opts.tasksPerCopy.map(([t]) => "prompt" in t && t.prompt)).toEqual([
      "Add dark mode, then stop",
      "Only the toggle",
    ]);
  });

  it("asks for no prompt when it starts no agent", async () => {
    await openOwn("Run Tests");
    expect(editors()).toHaveLength(0);
    expect(document.body.textContent).toContain("Starts on this copy in the background as soon as it's created.");
    const opts = await confirm("Run 3 in parallel");
    expect(opts.tasksPerCopy[1]).toEqual([{ kind: "action", actionName: "tests", prompt: undefined }]);
  });
});

describe("Run in duplicates", () => {
  it("says what it is, shows the prompt, and opens it for editing", async () => {
    await render({ seed });
    expect(document.querySelector("h3")?.textContent).toBe("Run in duplicates");
    expect(document.body.textContent).toContain("Runs this prompt in shop and in 2 fresh copies of it.");
    const preview = document.querySelector<HTMLButtonElement>('button[title="Edit the prompt"]')!;
    expect(preview.textContent).toBe("Add dark mode");
    expect(editors()).toHaveLength(0);
    await click(preview);
    expect(document.body.textContent).toContain("Prompt for all 3 runs");
    expect(document.activeElement).toBe(editors()[0]);
    await write(editors()[0], "Add dark mode and a test");
    expect(preview.textContent).toBe("Add dark mode and a test");
  });

  it("promises the copies the prompt only when an agent of theirs can take it", async () => {
    const piped = { name: "sum", label: "Sum up", cmd: `git log | claude -p "Sum this up"` };
    const withPiped = { ...project, actions: [piped] } as unknown as ProjectInfo;
    await render({ project: withPiped, seed: { ...seed, actionName: "sum" } });
    await click(document.querySelector<HTMLButtonElement>('button[title="Edit the prompt"]')!);
    expect(document.body.textContent).toContain("Only shop gets this prompt, in its open terminal.");
    await click(button("Run 3 in parallel"));
    const ran = () => confirmed.mock.lastCall![1].tasksPerCopy[0];
    expect(ran()).toEqual([{ kind: "action", actionName: "sum", prompt: undefined }]);

    await render({ project: withPiped, seed: { ...seed, actionName: "sum", agent: "claude" } });
    expect(document.body.textContent).toContain("Prompt for all 3 runs");
    await click(button("Run 3 in parallel"));
    expect(ran()).toMatchObject([{ kind: "command", command: "claude", prompt: "Add dark mode" }]);
  });

  it("names the agent that really starts on a row whose action can't take the prompt", async () => {
    const piped = { name: "sum", label: "Sum up", cmd: `git log | claude -p "Sum this up"` };
    const withPiped = { ...project, actions: [...project.actions!, piped] } as unknown as ProjectInfo;
    const rows = () => all<HTMLButtonElement>('button[title^="Run on this copy"]').map((b) => b.textContent);
    await render({ project: withPiped, seed: { ...seed, agent: "codex" } });
    expect(rows()).toEqual(["Default", "Default"]);
    await click(button("Default"));
    await click(all<HTMLButtonElement>("button").filter((b) => b.textContent === "Action").at(-1)!);
    expect(rows()).toEqual(["Action: Claude", "Default"]);
    await click(all<HTMLButtonElement>("button").filter((b) => b.textContent === "Claude").at(-1)!);
    await click(all<HTMLButtonElement>("button").find((b) => b.textContent === "Sum up")!);
    expect(rows()).toEqual(["Codex", "Default"]);
    expect(document.body.textContent).toContain("Sum up can't take a prompt, so Codex starts on this copy instead.");

    await click(document.querySelector<HTMLButtonElement>('button[title="Edit the prompt"]')!);
    for (const own of [1, 0]) await write(editors()[own], "");
    expect(rows()).toEqual(["Action: Sum up", "Default"]);

    await render({ project: withPiped, seed: { ...seed, actionName: "sum", agent: "claude" }, open: false });
    await render({ project: withPiped, seed: { ...seed, actionName: "sum", agent: "claude" } });
    expect(rows()).toEqual(["Claude Code", "Claude Code"]);
  });

  it("names a run after the model picked for it, and leaves a typed name alone", async () => {
    await render({ seed });
    await type(labels()[1], "mine");
    for (const at of [0, 1]) {
      await click(all<HTMLButtonElement>('button[title^="Model and level"]')[at]);
      await click(button("Opus"));
      await click(all<HTMLButtonElement>('button[title^="Model and level"]')[at]);
    }
    expect(labels().map((l) => l.value)).toEqual(["shop-opus", "mine"]);
    expect((await confirm("Run 3 in parallel")).labels).toEqual(["shop-opus", "mine"]);
  });
});
