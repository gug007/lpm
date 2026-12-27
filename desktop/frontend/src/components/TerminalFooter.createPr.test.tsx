// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DndContext } from "@dnd-kit/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildActionsModel } from "../actionsLayoutModel";

const mocks = vi.hoisted(() => ({
  pushed: true,
  fromMenu: () => {},
  modals: [] as Array<{ open: boolean; currentBranch: string; onClose: () => void }>,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../hooks/useGitStatus", () => ({
  useGitStatus: () => ({ status: { isGitRepo: true, branch: "docs/api" }, refresh: () => {} }),
}));
vi.mock("../hooks/useBranchPullRequest", () => ({ useBranchPullRequest: () => ({ pr: null, commit: null }) }));
vi.mock("../hooks/useCanCreatePr", () => ({
  useCanCreatePr: () => (mocks.pushed ? { noun: "pull request", short: "PR" } : null),
}));
vi.mock("./WorkSharingButton", () => ({ WorkSharingButton: () => null }));
vi.mock("./AppTip", () => ({ AppTip: () => null }));
vi.mock("./BranchSwitcher", () => ({
  BranchSwitcher: ({ onCreatePr }: { onCreatePr: () => void }) => {
    mocks.fromMenu = onCreatePr;
    return null;
  },
}));
vi.mock("./PRModal", () => ({
  PRModal: (props: (typeof mocks.modals)[number]) => {
    mocks.modals.push(props);
    return null;
  },
}));

import { TerminalFooter } from "./TerminalFooter";

let container: HTMLDivElement;
let root: Root;
const model = buildActionsModel([], []);
const render = () => {
  mocks.modals = [];
  act(() =>
    root.render(
      <DndContext>
        <TerminalFooter
          projectName="docs"
          projectPath="/p"
          items={model.footerItems}
          layout={model.layout}
          onRunAction={() => {}}
        />
      </DndContext>,
    ),
  );
};
const button = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Create PR");

beforeEach(() => {
  mocks.pushed = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("opens one dialog from the footer's button, which outlives the button", () => {
  expect(mocks.modals).toHaveLength(1);
  act(() => button()!.click());
  expect(mocks.modals.at(-1)).toMatchObject({ open: true, currentBranch: "docs/api" });
  mocks.pushed = false;
  render();
  expect(button()).toBeUndefined();
  expect(mocks.modals.at(-1)!.open).toBe(true);
});

it("opens the same dialog from the commit menu", () => {
  act(() => mocks.fromMenu());
  expect(mocks.modals.at(-1)!.open).toBe(true);
  act(() => mocks.modals.at(-1)!.onClose());
  expect(mocks.modals.at(-1)!.open).toBe(false);
});
