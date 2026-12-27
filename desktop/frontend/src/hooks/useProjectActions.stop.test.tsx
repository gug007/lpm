// @vitest-environment happy-dom
import { act, createRef, useImperativeHandle, type Ref } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActionInfo } from "../types";

const runAction = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve()));
const stopCommand = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve()));
const listeners = vi.hoisted(() => ({}) as Record<string, (data: unknown) => void>);
vi.mock("../../bridge/commands", () => ({ CheckActionPortConflict: vi.fn(), RunAction: runAction, StopCommand: stopCommand }));
vi.mock("../../bridge/runtime", () => ({ 
  EventsOnReady: (name: string, cb: (data: unknown) => void) => {
    listeners[name] = cb;
    return Promise.resolve(() => {});
  },
 }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock("./backgroundActionRun", () => ({ runBackgroundAction: vi.fn() }));

import { useProjectActions, type UseProjectActionsResult } from "./useProjectActions";

import { useActionRunMarks } from "../store/actionRunMarks";
import { useActionRuns } from "../store/actionRuns";

const watch = { name: "watch", label: "Watch", cmd: "npm run watch {{dir}}", type: "", confirm: false } as ActionInfo;

let container: HTMLDivElement;
let root: Root;
const hold = createRef<UseProjectActionsResult>();

function Harness({ hold }: { hold: Ref<UseProjectActionsResult> }) {
  const result = useProjectActions({ projectName: "web", terminalViewRef: { current: null }, onSwitchToTerminal: () => {} });
  useImperativeHandle(hold, () => result);
  return null;
}

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Harness hold={hold} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("stops the run on screen, which frees the buttons and leaves no failure mark", async () => {
  await act(async () => hold.current!.handleRunAction(watch));
  const runId = hold.current!.modals.running.shown!.id;
  expect(useActionRuns.getState().runs["web/watch"]).toBeDefined();

  await act(async () => hold.current!.modals.running.onStop());
  expect(stopCommand).toHaveBeenCalledWith("web", runId);
  await act(async () => listeners["action-done"]({ runId, success: false, error: "stopped" }));
  expect(useActionRuns.getState().runs).toEqual({});
  expect(useActionRunMarks.getState().marks).toEqual({});
});

it("says what a confirmed run will use", async () => {
  await act(async () => hold.current!.handleRunAction({ ...watch, confirm: true, cmd: "npm run watch" }));
  expect(hold.current!.modals.confirm.command).toBe("npm run watch");
});
