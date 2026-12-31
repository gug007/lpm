// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ArchivedProject, ProjectSize } from "../../projectArchive";
import { ArchiveFreeDialog } from "./ArchiveFreeDialog";

const web = { name: "web", label: "Web", machine: "" } as ArchivedProject;
let container: HTMLElement;
let root: Root;
const ask = (paths: string[], onConfirm = vi.fn()) => {
  const size: ProjectSize = { bytes: 9e9, rebuildable: paths.map((path) => ({ path, bytes: 1e9 })) };
  return act(async () =>
    root.render(<ArchiveFreeDialog projects={[web]} sizes={new Map([["web", size]])} onCancel={() => {}} onConfirm={onConfirm} />),
  );
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("says what is deleted and that the next Start brings the packages back", async () => {
  const onConfirm = vi.fn();
  await ask(["node_modules", "apps/web/.next"], onConfirm);
  const said = document.body.textContent;
  expect(said).toContain("Free 2 GB?");
  expect(said).toContain("Deletes node_modules and .next in Web.");
  expect(said).toContain("The next Start after Unarchive installs the packages again.");
  expect(said).not.toMatch(/Trash|Recycle/);
  const free = [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Free 2 GB");
  await act(async () => free!.click());
  expect(onConfirm).toHaveBeenCalled();
});

it("speaks of a build where only build files go", async () => {
  await ask(["target"]);
  expect(document.body.textContent).toContain("The next build after Unarchive makes them again.");
});
