// @vitest-environment happy-dom
import { act, createRef, useImperativeHandle, type Ref } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActionInfo } from "../types";

const runAction = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve()));
vi.mock("../../bridge/commands", () => ({ CheckActionPortConflict: vi.fn(), RunAction: runAction }));
vi.mock("../../bridge/runtime", () => ({ EventsOnReady: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock("./backgroundActionRun", () => ({ runBackgroundAction: vi.fn() }));

import { useProjectActions, type UseProjectActionsResult } from "./useProjectActions";

const RERUN = "npm test -- src/price.test.ts";
const test = {
  name: "test",
  label: "Run Tests",
  cmd: "npm test {{suite}}",
  type: "",
  inputs: [{ key: "suite", label: "Suite", type: "text", required: true, placeholder: "", default: "", persist: false }],
} as ActionInfo;

let container: HTMLDivElement;
let root: Root;
const hold = createRef<UseProjectActionsResult>();

function Harness({ hold }: { hold: Ref<UseProjectActionsResult> }) {
  const result = useProjectActions({ projectName: "web", terminalViewRef: { current: null }, onSwitchToTerminal: () => {} });
  useImperativeHandle(hold, () => result);
  return null;
}

beforeEach(async () => {
  runAction.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Harness hold={hold} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const run = async (action: ActionInfo) =>
  act(async () => hold.current!.handleRunAction(action, { inputValues: { suite: "unit" }, skipPrompts: true }));

it("runs only the failed tests with the answers the run had", async () => {
  await run(test);
  await act(async () => hold.current!.modals.running.onRunFailed(RERUN));
  expect(runAction).toHaveBeenLastCalledWith("web", "test", { suite: "unit" }, expect.any(String), RERUN);
  expect(hold.current!.modals.inputs.action).toBeNull();
  expect(hold.current!.modals.running.shown?.failedOnly).toBe(RERUN);
});

it("asks first when the action does", async () => {
  await run({ ...test, confirm: true });
  await act(async () => hold.current!.modals.running.onRunFailed(RERUN));
  expect(runAction).toHaveBeenCalledTimes(1);
  await act(async () => hold.current!.modals.confirm.onConfirm());
  expect(runAction).toHaveBeenLastCalledWith("web", "test", { suite: "unit" }, expect.any(String), RERUN);
});
