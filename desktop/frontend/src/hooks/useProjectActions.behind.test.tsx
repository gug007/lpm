// @vitest-environment happy-dom
import { act, createRef, useImperativeHandle, type Ref } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActionInfo } from "../types";

const runAction = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve()));
const stopCommand = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve()));
const listeners = vi.hoisted(() => ({}) as Record<string, Set<(data: unknown) => void>>);
vi.mock("../../bridge/commands", () => ({ CheckActionPortConflict: vi.fn(), RunAction: runAction, StopCommand: stopCommand }));
vi.mock("../../bridge/runtime", () => ({
  EventsOnReady: (name: string, cb: (data: unknown) => void) => {
    (listeners[name] ??= new Set()).add(cb);
    return Promise.resolve(() => listeners[name].delete(cb));
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock("./backgroundActionRun", () => ({ runBackgroundAction: vi.fn() }));

import { useProjectActions, type UseProjectActionsResult } from "./useProjectActions";
import { useActionRunMarks } from "../store/actionRunMarks";
import { useActionRuns } from "../store/actionRuns";

const action = (name: string) => ({ name, label: name, cmd: `npm run ${name}`, type: "", confirm: false }) as ActionInfo;
const [test, build] = [action("test"), action("build")];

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
  stopCommand.mockClear();
  useActionRunMarks.setState({ marks: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Harness hold={hold} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const click = (a: ActionInfo) => act(async () => hold.current!.handleRunAction(a));
const emit = (name: string, data: unknown) => act(async () => [...(listeners[name] ?? [])].forEach((cb) => cb(data)));
const card = () => hold.current!.modals.running;
const live = () => useActionRuns.getState().runs;
const marks = () => useActionRunMarks.getState().marks;

it("keeps a run going behind its button, and a click brings all of its output back", async () => {
  await click(test);
  const runId = card().shown!.id;
  expect(live()["web/test"].reopen).toBeUndefined();
  await emit("action-output", { runId, line: "one" });
  await act(async () => card().onClose());
  expect(card().shown).toBeNull();
  expect(live()["web/test"].reopen).toBeDefined();
  await emit("action-output", { runId, line: "two" });

  await click(test);
  expect(runAction).toHaveBeenCalledTimes(1);
  expect(card().shown!.run.snapshot().lines).toEqual(["one", "two"]);
  await act(async () => card().onStop());
  expect(stopCommand).toHaveBeenCalledWith("web", runId);
});

it("runs a second action in its own card and leaves the first one running", async () => {
  await click(test);
  const first = card().shown!.id;
  await click(build);
  expect(card().shown!.action.name).toBe("build");
  expect(live()["web/test"].reopen).toBeDefined();
  expect(live()["web/build"].reopen).toBeUndefined();
  await emit("action-output", { runId: first, line: "still here" });
  await act(async () => live()["web/test"].reopen!());
  expect(card().shown!.id).toBe(first);
  expect(card().shown!.run.snapshot().lines).toEqual(["still here"]);
  expect(live()["web/build"].reopen).toBeDefined();
  expect(stopCommand).not.toHaveBeenCalled();
});

it("marks the button when a run ends with its card closed", async () => {
  await click(test);
  const passing = card().shown!.id;
  await act(async () => card().onClose());
  await emit("action-done", { runId: passing, success: true });
  expect(live()).toEqual({});
  expect(marks()["web/test"]).toMatchObject({ ok: true });

  await click(build);
  const failing = card().shown!.id;
  await act(async () => card().onClose());
  await emit("action-output", { runId: failing, line: "boom" });
  await emit("action-done", { runId: failing, success: false, error: "exit status 1" });
  expect(live()).toEqual({});
  expect(marks()["web/build"].ok).toBe(false);
  await act(async () => marks()["web/build"].reopen!());
  expect(card().shown!.run.snapshot().lines).toEqual(["boom"]);

  await click(build);
  expect(runAction).toHaveBeenCalledTimes(3);
});

it("lets go of every run when the project's view does", async () => {
  await click(test);
  await click(build);
  act(() => root.unmount());
  expect(live()).toEqual({});
  expect([...listeners["action-output"]]).toEqual([]);
  root = createRoot(container);
});
