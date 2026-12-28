// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./ClaudeAccountSubmenu", () => ({ ClaudeAccountSubmenu: () => null }));

import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { useSessionModelQuestion } from "../store/sessionModelQuestion";
import { SelectionContextMenu } from "./SelectionContextMenu";

let root: Root;
const onClose = vi.fn();
const item = () => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Model & Level"));

function open(projectNames: string[]) {
  act(() =>
    root.render(
      <SelectionContextMenu
        x={0}
        y={0}
        projectNames={projectNames}
        groups={null}
        anyInGroup={false}
        claude={{ items: {}, empty: false } as unknown as ClaudeAccountMenu}
        removeVerb="Remove"
        onDelete={() => {}}
        onMoveToGroup={() => {}}
        onCreateGroupWith={() => {}}
        onCancel={() => {}}
        onClose={onClose}
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  onClose.mockClear();
  useSessionModelQuestion.setState({ asked: null });
  const tabs = (...ids: string[]) => ({ ids, selected: null, working: [], waiting: [] });
  useProjectClaudeTabs.setState({ byProject: { api: tabs("t1"), shop: tabs("t2", "t3"), docs: tabs() } });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

it("asks about the sessions of every selected project, and of no other", () => {
  open(["shop", "docs", "site"]);
  expect(document.body.textContent).toContain("3 selected");
  act(() => item()!.click());
  expect(useSessionModelQuestion.getState().asked).toEqual({
    projectNames: ["shop", "docs", "site"],
    sessions: [{ projectName: "shop", ids: ["t2", "t3"] }],
  });
  expect(onClose).toHaveBeenCalled();
});

it("has nothing to offer where no selected project runs Claude", () => {
  open(["docs", "site"]);
  expect(item()).toBeUndefined();
});
