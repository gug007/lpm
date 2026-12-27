// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ own: "", repo: "", save: vi.fn() }));

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => disk.own,
  ReadRepoConfig: async () => disk.repo,
  SaveRepoConfig: disk.save,
}));
vi.mock("../hooks/useConfigFix", () => ({
  useConfigFix: () => ({ available: false, fixing: false, fix: vi.fn(), cancel: () => {} }),
}));
vi.mock("./MonacoEditor", () => ({ MonacoEditor: ({ value }: { value: string }) => <pre>{value}</pre> }));
vi.mock("./VisualConfigEditor", () => ({ VisualConfigEditor: () => <div data-form /> }));
vi.mock("./AIGenerateModal", () => ({ AIGenerateModal: () => null }));

import { ConfigEditor } from "./ConfigEditor";

let container: HTMLDivElement;
let root: Root;
let project = 0;

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text));
const click = (text: string) => act(async () => button(text)!.click());
const editor = () => container.querySelector("pre")?.textContent;

async function openShared(own: string, repo: string) {
  Object.assign(disk, { own, repo });
  project += 1;
  await act(async () =>
    root.render(<ConfigEditor projectName={`shop-${project}`} onSaved={() => {}} back={{ label: "shop", onClick: () => {} }} startOn="repo" />),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  disk.save.mockReset().mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const OWN = "name: shop\nservices:\n  api:\n    cmd: bin/api\n    env:\n      TOKEN: s3cret\n";
const SETUP = "services:\n  api:\n    cmd: bin/api\n";

it("copies the setup for review, and writes the file only on Save", async () => {
  await openShared(OWN, "");
  expect(container.textContent).toContain("Nothing is shared yet");
  expect(editor()).toBeUndefined();
  await click("Copy my setup");
  expect(editor()).toBe(SETUP);
  expect(container.textContent).toContain("1 variable was left out, as anyone with the code could read its value: TOKEN of api.");
  expect(container.textContent).not.toContain("s3cret");
  expect(disk.save).not.toHaveBeenCalled();
  await click("Save");
  expect(disk.save).toHaveBeenCalledWith(expect.any(String), SETUP);
  expect(container.textContent).not.toContain("left out");
  expect(editor()).toBe(SETUP);
});

it("asks again once a copy is discarded", async () => {
  await openShared(OWN, "");
  await click("Copy my setup");
  await click("Discard");
  expect(container.textContent).toContain("Nothing is shared yet");
});

it("starts empty, the only choice without a setup of one's own", async () => {
  await openShared("name: shop\n", "");
  expect(button("Copy my setup")!.disabled).toBe(true);
  await click("Start empty");
  expect(editor()).toBe("");
});

it("opens a file that exists in the editor", async () => {
  await openShared(OWN, "actions:\n  test: npm test\n");
  expect(editor()).toBe("actions:\n  test: npm test\n");
  expect(container.textContent).not.toContain("Nothing is shared yet");
});
