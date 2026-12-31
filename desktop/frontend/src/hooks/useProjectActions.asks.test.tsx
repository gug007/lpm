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

const deploy = { name: "deploy", label: "Deploy", cmd: "./deploy.sh", type: "", confirm: true } as ActionInfo;
const migrate = {
  name: "migrate",
  label: "Migrate",
  cmd: "./migrate.sh {{name}} {{db}}",
  type: "",
  confirm: true,
  inputs: [
    { key: "name", label: "Migration name", required: true },
    { key: "db", label: "", required: true },
  ],
} as ActionInfo;

async function told(action: ActionInfo, given?: Record<string, string>) {
  const onTab = vi.fn();
  await act(async () => hold.current!.handleRunAction(action, { onTab, given }));
  return onTab.mock.calls;
}

it("tells the terminal what an action waits for, before anything runs", async () => {
  expect(await told(deploy)).toEqual([[{ asks: { kind: "confirm", label: "Deploy", command: "./deploy.sh" } }]]);
  expect(await told(migrate)).toEqual([[{ asks: { kind: "inputs", label: "Migrate", input: "Migration name" } }]]);
  expect(await told(migrate, { name: "users" })).toEqual([[{ asks: { kind: "inputs", label: "Migrate", input: "db" } }]]);
  expect(await told(migrate, { name: "users", db: "main" })).toEqual([
    [{ asks: { kind: "confirm", label: "Migrate", command: "./migrate.sh users main" } }],
  ]);
  expect(runAction).not.toHaveBeenCalled();
});

it("says nothing about asking for one that runs at once", async () => {
  const calls = await told({ ...deploy, confirm: false });
  expect(calls).toEqual([[{}]]);
  expect(runAction).toHaveBeenCalledTimes(1);
});
