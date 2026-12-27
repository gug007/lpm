// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ projects: [] as object[] }));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: typeof state) => unknown) => select(state) }));

import { SwitchBusyDialog } from "../components/SwitchBusyDialog";
import { useSwitchGuard } from "./useSwitchGuard";

let container: HTMLDivElement;
let root: Root;
const run = vi.fn();

function Host() {
  const { asked, guard, dismiss } = useSwitchGuard("web");
  return (
    <>
      <button onClick={() => guard("main", run)}>go</button>
      <SwitchBusyDialog asked={asked} onDismiss={dismiss} />
    </>
  );
}

const show = (value: string, name = "web") => {
  state.projects = [{ name, statusEntries: [{ key: "claude_code_1", value }] }];
  act(() => root.render(<Host />));
};
const click = (text: string) =>
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  run.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("switching a branch", () => {
  it("goes straight through with no agent working here", () => {
    show("Done");
    click("go");
    show("Running", "web-copy");
    click("go");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("asks once while one is, and Cancel leaves the branch alone", () => {
    show("Running");
    click("go");
    expect(document.body.textContent).toContain("Switch while Claude is working?");
    expect(run).not.toHaveBeenCalled();
    click("Cancel");
    expect(run).not.toHaveBeenCalled();
    click("go");
    click("Switch");
    expect(run).toHaveBeenCalledTimes(1);
  });
});
