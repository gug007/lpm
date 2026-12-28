import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, vi } from "vitest";
import type { DuplicateDraft } from "../duplicateDraft";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { BulkDuplicateDialog, type BulkDuplicateOptions, type DuplicatePromptSeed } from "./BulkDuplicateDialog";

export const project = {
  name: "shop",
  root: "/src/shop",
  actions: [
    { name: "claude", label: "Claude", cmd: "claude" },
    { name: "codex", label: "Codex", cmd: "codex --full-auto" },
    { name: "tests", label: "Run Tests", cmd: "npm test" },
  ],
} as unknown as ProjectInfo;

export const seed: DuplicatePromptSeed = {
  prompt: { text: "Add dark mode", images: [], pending: false },
  count: 2,
  actionName: "claude",
};

export const confirmed = vi.fn<(count: number, opts: BulkDuplicateOptions, draft: DuplicateDraft) => void>();

let host: HTMLDivElement;
let root: Root;

/** Gives each test of the file a page of its own to draw the dialog in. */
export function setUpDialogPage() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
}

export const render = (props: Partial<Parameters<typeof BulkDuplicateDialog>[0]> = {}) =>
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

export const all = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];
export const editors = () => all<HTMLElement>('[role="textbox"]');
export const named = (text: string) => all<HTMLButtonElement>("button").filter((b) => b.textContent === text);
export const rowButtons = () => all<HTMLButtonElement>('button[title^="Run on this"]');
export const rows = () => rowButtons().map((b) => b.textContent);
export const count = () => document.querySelector<HTMLInputElement>('input[aria-label^="Number of"]')!;
export const click = (el: HTMLElement) => act(async () => el.click());
export const type = (el: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
export const write = (el: HTMLElement, value: string) =>
  act(async () => {
    el.textContent = value;
    el.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
