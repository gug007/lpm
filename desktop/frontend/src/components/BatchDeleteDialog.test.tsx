// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UnsavedWork } from "../unsavedWork";
import type { ProjectInfo } from "../types";

const disk = vi.hoisted(() => ({ work: {} as Record<string, unknown>, merged: true as unknown }));
vi.mock("../unsavedWork", async (original) => ({
  ...(await original<object>()),
  loadUnsavedWork: async (root: string) => {
    const work = await disk.work[root];
    if (work === "offline") throw "not connected";
    return work ?? null;
  },
}));
vi.mock("../../bridge/commands", () => ({
  BranchPullRequest: async () => (disk.merged ? { number: 41, state: "MERGED", headMerged: true } : null),
}));
const app = vi.hoisted(() => ({ projects: [] as unknown[] }));
vi.mock("../store/app", () => ({
  useAppStore: Object.assign((pick: (s: unknown) => unknown) => pick(app), { getState: () => app }),
}));

import { BatchDeleteDialog } from "./BatchDeleteDialog";

const CLEAN: UnsavedWork = {
  changed: 0,
  untracked: 0,
  unpushed: 0,
  base: null,
  onlyHere: { commits: 2, offHead: 0, stashes: 0, head: "abc", ignored: [] },
};
const copies = ["a", "b", "c"].map((name) => ({ name, label: name, root: `/${name}`, parentName: "shop" }) as ProjectInfo);

let container: HTMLDivElement;
let root: Root;
const onCancel = vi.fn();
const onConfirm = vi.fn();

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const phrase = () => document.querySelector<HTMLInputElement>("input:not([type=checkbox])");
const tick = (label: string) =>
  act(() => document.querySelector<HTMLInputElement>(`input[aria-label="Delete ${label}"]`)!.click());
const rows = () => [...document.querySelectorAll("li")].map((li) => li.textContent);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const type = (text: string) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(phrase()!, text);
    phrase()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

async function show(merged: boolean, projects = copies) {
  await act(async () =>
    root.render(
      <BatchDeleteDialog
        open
        projects={projects}
        projectByName={new Map()}
        merged={merged}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  disk.work = { "/a": CLEAN, "/b": CLEAN, "/c": CLEAN };
  disk.merged = true;
  app.projects = copies;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("copies offered because they've merged", () => {
  it("go without a phrase once each is found merged with nothing left in it", async () => {
    let finish!: (work: UnsavedWork) => void;
    disk.work["/c"] = new Promise((r) => (finish = r));
    await show(true);
    await settle();
    expect(phrase()).not.toBeNull();
    expect(button("Delete 3").disabled).toBe(true);

    finish(CLEAN);
    await settle();
    expect(phrase()).toBeNull();
    expect(document.activeElement).toBe(button("Cancel"));
    expect(rows().every((row) => row?.includes("merged"))).toBe(true);
    act(() => button("Delete 3").click());
    await settle();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["has new changes", () => (disk.work["/b"] = { ...CLEAN, changed: 1 })],
    ["has an untracked file", () => (disk.work["/b"] = { ...CLEAN, untracked: 1 })],
    ["has commits on another branch", () => (disk.work["/b"] = { ...CLEAN, onlyHere: { ...CLEAN.onlyHere!, offHead: 1 } })],
    ["couldn't be checked", () => (disk.work["/b"] = "offline")],
    ["is on a computer that doesn't compare ignored files", () => (disk.work["/b"] = { ...CLEAN, onlyHere: { ...CLEAN.onlyHere!, ignored: undefined } })],
    ["isn't merged any more", () => (disk.merged = false)],
  ])("still ask for the phrase when one %s", async (_, change) => {
    change();
    await show(true);
    await settle();
    expect(phrase()).not.toBeNull();
    expect(button("Delete 3").disabled).toBe(true);
    type("delete 3");
    act(() => button("Delete 3").click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ask for it again when something changed while the dialog was open", async () => {
    await show(true);
    await settle();
    disk.work["/a"] = { ...CLEAN, untracked: 1 };
    act(() => button("Delete 3").click());
    await settle();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(phrase()).not.toBeNull();
    expect(rows()[0]).toContain("1 uncommitted file");
  });

  it("ask for it while an agent is at work in one", async () => {
    app.projects = [
      { ...copies[0], statusEntries: [{ key: "claude", value: "Running", paneID: "t1" }] },
      ...copies.slice(1),
    ];
    await show(true);
    await settle();
    expect(phrase()).not.toBeNull();
  });

  it("aren't deleted when the dialog is closed during the last look", async () => {
    await show(true);
    await settle();
    act(() => button("Delete 3").click());
    act(() => root.render(null));
    await settle();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("any other copies", () => {
  it("are listed with unsaved work first and counted", async () => {
    disk.work["/c"] = { ...CLEAN, changed: 3 };
    await show(false);
    await settle();
    expect(rows().map((row) => row?.[0])).toEqual(["c", "a", "b"]);
    expect(document.body.textContent).toContain("1 of 3 has unsaved work");
  });

  it("go without a phrase when nothing in them is only there", async () => {
    disk.merged = null;
    const nothing = { ...CLEAN, onlyHere: { ...CLEAN.onlyHere!, commits: 0 } };
    disk.work = { "/a": nothing, "/b": nothing, "/c": CLEAN };
    await show(false, copies.slice(0, 2));
    await settle();
    expect(phrase()).toBeNull();
    expect(document.body.textContent).toContain("Nothing is lost");
    expect(document.activeElement).toBe(button("Cancel"));
    act(() => button("Delete 2").click());
    await settle();
    expect(onConfirm).toHaveBeenCalledWith(["a", "b"]);
  });

  it("ask for the phrase when an ignored file is only in one", async () => {
    disk.work["/b"] = { ...CLEAN, onlyHere: { ...CLEAN.onlyHere!, ignored: [".env.local"] } };
    await show(false);
    await settle();
    expect(phrase()).not.toBeNull();
    expect(rows()[0]).toBe("b1 ignored file differs");
  });

  it("ask for the phrase when an original goes too", async () => {
    await show(false, [{ name: "blog", label: "blog", root: "/blog" } as ProjectInfo, ...copies]);
    await settle();
    expect(phrase()!.placeholder).toBe("delete 4");
  });

  it("can be left out one by one", async () => {
    disk.work["/c"] = { ...CLEAN, changed: 3 };
    await show(false);
    await settle();
    expect(phrase()!.placeholder).toBe("delete 3");
    tick("c");
    expect(rows()[0]).toBe("cstays · 3 uncommitted files");
    expect(document.querySelector("h3")!.textContent).toBe("Delete 2 projects?");
    expect(document.body.textContent).not.toContain("has unsaved work");
    expect(phrase()).toBeNull();
    act(() => button("Delete 2").click());
    await settle();
    expect(onConfirm).toHaveBeenCalledWith(["a", "b"]);
  });

  it("can't be deleted with none of them ticked", async () => {
    await show(false);
    await settle();
    for (const name of ["a", "b", "c"]) tick(name);
    expect(phrase()).toBeNull();
    expect(button("Delete").disabled).toBe(true);
  });

  it("say which one an agent works in", async () => {
    app.projects = [
      copies[0],
      { ...copies[1], statusEntries: [{ key: "claude_code_1", value: "Running", paneID: "t1" }] },
      copies[2],
    ];
    await show(false);
    await settle();
    expect(rows()[1]).toBe("bagent workingmerged");
    expect(phrase()).not.toBeNull();
    tick("b");
    expect(phrase()).toBeNull();
  });

  it("says Remove all the way when every folder stays", async () => {
    await show(false, ["shop", "blog"].map((name) => ({ name, label: name, root: `/${name}` }) as ProjectInfo));
    expect(document.querySelector("h3")!.textContent).toBe("Remove 2 projects from lpm?");
    expect(document.body.textContent).toContain("Both folders stay on disk.");
    expect(phrase()!.placeholder).toBe("remove 2");
    expect(document.body.textContent).not.toMatch(/delete/i);
    type("remove 2");
    act(() => button("Remove 2").click());
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
