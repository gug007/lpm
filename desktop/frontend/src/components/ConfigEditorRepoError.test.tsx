// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const REPO = "services:\n  web:\n    cmd: npm run dev\n   port: 3000\n";
const ERROR = "did not find expected key at line 4 column 4";
const fix = vi.hoisted(() => vi.fn());

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => "name: shop\n",
  ReadRepoConfig: async () => REPO,
}));
vi.mock("../hooks/useConfigFix", () => ({
  useConfigFix: () => ({ available: true, fixing: false, fix, cancel: () => {} }),
}));
vi.mock("./MonacoEditor", () => ({
  MonacoEditor: ({ value, reveal }: { value: string; reveal?: { line: number } }) => (
    <pre data-line={reveal?.line}>{value}</pre>
  ),
}));
vi.mock("./VisualConfigEditor", () => ({ VisualConfigEditor: () => <div data-form /> }));
vi.mock("./AIGenerateModal", () => ({ AIGenerateModal: () => null }));

import { ConfigEditor } from "./ConfigEditor";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fix.mockReset().mockResolvedValue(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (props: Partial<Parameters<typeof ConfigEditor>[0]>) =>
  act(async () =>
    root.render(
      <ConfigEditor projectName="shop" onSaved={() => {}} back={{ label: "shop", onClick: () => {} }} {...props} />,
    ),
  );

it("opens the shared file at the line that keeps it from loading", async () => {
  await show({ repoError: ERROR, startWith: "line", startOn: "repo" });
  const editor = container.querySelector("pre")!;
  expect(editor.textContent).toBe(REPO);
  expect(editor.dataset.line).toBe("4");
  expect(container.textContent).toContain("Go to line 4");
  expect(fix).not.toHaveBeenCalled();
});

it("asks AI to fix the shared file, not the project's own", async () => {
  await show({ repoError: ERROR, startWith: "fix", startOn: "repo" });
  expect(fix).toHaveBeenCalledExactlyOnceWith(REPO, ERROR);
});

it("opens the project's own settings as before when nothing sent it to the shared file", async () => {
  await show({ repoError: ERROR });
  expect(container.querySelector("[data-form]")).not.toBeNull();
  expect(container.textContent).not.toContain("Go to line 4");
});
