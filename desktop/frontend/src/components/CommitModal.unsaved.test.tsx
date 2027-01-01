// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({ GitChangedFiles: vi.fn() }));
const tree = vi.hoisted(() => ({
  props: {} as { unsaved: ReadonlySet<string>; onToggleFile: (path: string) => void },
}));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn() }));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) =>
      prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null))),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));
vi.mock("../hooks/useSelectedLineCounts", () => ({
  useSelectedLineCounts: () => ({ selected: null, byPath: new Map() }),
}));
vi.mock("./ChangedFilesTree", () => ({
  ChangedFilesTree: (props: typeof tree.props) => {
    tree.props = props;
    return null;
  },
  TriStateCheckbox: () => null,
  checkState: () => "all",
}));

import { CommitModal } from "./CommitModal";
import { useUnsavedEdits, type SaveResult } from "../store/unsavedEdits";

let container: HTMLDivElement;
let root: Root;
const save = vi.fn<(path: string) => Promise<SaveResult>>();
const show = vi.fn();
const onClose = vi.fn();
const note = () =>
  [...document.querySelectorAll('[role="status"]')].find((p) => p.textContent!.includes("haven't saved"))?.textContent;
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
const settle = (fn: () => unknown = () => {}) =>
  act(async () => {
    await fn();
    await new Promise((r) => setTimeout(r, 0));
  });
const edit = (tabId: string, ...paths: string[]) =>
  useUnsavedEdits.getState().put(tabId, paths.length ? { root: "/blog", dirty: new Set(paths), save, show } : null);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useUnsavedEdits.setState({ tabs: new Map() });
  commands.GitChangedFiles.mockResolvedValue([
    { path: "src/billing.ts", status: "modified", staged: false },
    { path: "src/plan.ts", status: "modified", staged: false },
  ]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await settle(() =>
    root.render(<CommitModal open projectName="blog" projectPath="/blog" onClose={onClose} onCommitted={vi.fn()} />),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("edits a tab hasn't saved", () => {
  it("says nothing without one, or for a file that isn't listed", async () => {
    expect(note()).toBeUndefined();
    await settle(() => edit("files-1", "src/other.ts"));
    expect(note()).toBeUndefined();
    expect(tree.props.unsaved.size).toBe(0);
  });

  it("names the file, marks its row, and leaves out an unticked one", async () => {
    await settle(() => edit("files-1", "src/billing.ts"));
    expect(note()).toBe("billing.ts has edits you haven't saved. They won't be in this commit.");
    expect([...tree.props.unsaved]).toEqual(["src/billing.ts"]);
    await settle(() => edit("files-2", "src/plan.ts"));
    expect(note()).toBe("2 files have edits you haven't saved. They won't be in this commit.");
    expect(button("Save them")).toBeDefined();
    await settle(() => tree.props.onToggleFile("src/billing.ts"));
    expect(note()).toContain("plan.ts has edits");
    expect(tree.props.unsaved.size).toBe(2);
  });

  it("saves it where it is, then reads the changes again", async () => {
    save.mockImplementation(async () => {
      edit("files-1");
      return "saved";
    });
    await settle(() => edit("files-1", "src/billing.ts"));
    commands.GitChangedFiles.mockClear();
    await settle(() => button("Save it")!.click());
    expect(save).toHaveBeenCalledExactlyOnceWith("src/billing.ts");
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Saved");
    expect(commands.GitChangedFiles).toHaveBeenCalledOnce();
    expect(note()).toBeUndefined();
    expect(show).not.toHaveBeenCalled();
  });

  it("doesn't commit while it's saving", async () => {
    let saved = (_: SaveResult) => {};
    save.mockImplementation(() => new Promise((r) => (saved = r)));
    await settle(() => edit("files-1", "src/billing.ts"));
    await settle(() => {
      const message = document.querySelector<HTMLTextAreaElement>('textarea[placeholder="Describe your changes..."]')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(message, "Fix billing");
      message.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const commit = () => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Commit"))!;
    expect(commit().disabled).toBe(false);
    await settle(() => button("Save it")!.click());
    expect(commit().disabled).toBe(true);
    await settle(() => saved("saved"));
    expect(commit().disabled).toBe(false);
  });

  it("leaves for the tab of one that changed on disk, still unsaved", async () => {
    save.mockResolvedValue("conflict");
    await settle(() => edit("files-1", "src/billing.ts"));
    await settle(() => button("Save it")!.click());
    expect(show).toHaveBeenCalledExactlyOnceWith("src/billing.ts");
    expect(onClose).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledOnce();
    expect(note()).toContain("billing.ts has edits");
  });
});
