// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../hooks/useGitChanged", () => ({ useGitChanged: () => {} }));

import { ReviewScopeSwitch, type ReviewScope } from "./ReviewScopeSwitch";
import type { TurnChanges } from "./useLastTurn";

const turn = (running: boolean): TurnChanges => ({
  status: "ready",
  turn: { base: "a", head: "b", at: Date.now(), agent: "codex", running, files: [{ path: "a.ts", status: "added" }] },
});

let container: HTMLDivElement;
let root: Root;
const onChange = vi.fn();

function show(scope: ReviewScope, last: TurnChanges, viewed = 0) {
  act(() =>
    root.render(
      <ReviewScopeSwitch
        scope={scope}
        uncommitted={3}
        turn={last}
        branch={{ status: "ready", base: null, files: [] }}
        viewed={viewed}
        files={3}
        onChange={onChange}
      />,
    ),
  );
}

const segment = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name)) as HTMLButtonElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  onChange.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("offers the last turn beside the uncommitted files, with how far the review got", () => {
  show("uncommitted", turn(false), 1);
  expect(segment("Last turn").textContent).toBe("Last turn1");
  expect(container.textContent).toContain("1 of 3 viewed");
  act(() => segment("Last turn").click());
  expect(onChange).toHaveBeenCalledWith("turn");
  expect(segment("Branch").disabled).toBe(true);
});

it("counts a turn still going only while it is followed", () => {
  show("uncommitted", turn(true));
  expect(segment("Last turn").textContent).toBe("Last turn");
  show("turn", turn(true));
  expect(segment("Last turn").textContent).toBe("Last turn1");
  expect(container.textContent).toContain("Codex’s turn, still going · read-only");
});
