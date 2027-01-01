// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  set: vi.fn(async () => {}),
  waiting: vi.fn(async () => false),
}));
vi.mock("../../../bridge/commands", () => ({ SetTellWhen: h.set, TellWhenWaiting: h.waiting }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { applyTerminalCommandEvent, useTerminalCommands } from "../../store/terminalCommands";
import { TellWhenItem } from "./TellWhenItem";

let host: HTMLDivElement;
let root: Root;
const close = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  useTerminalCommands.setState({ byId: {} });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const runs = (command: string) => applyTerminalCommandEvent({ id: "web-1", command, at: 1 });
const open = () =>
  act(async () => root.render(<TellWhenItem projectName="web" terminalId="web-1" onClose={close} />));
const row = () => host.querySelector("button");

it("is there only while a command that isn't an agent runs", async () => {
  await open();
  expect(row()).toBeNull();
  await act(async () => runs("claude --resume"));
  expect(row()).toBeNull();
  await act(async () => runs("go test ./..."));
  expect(row()!.textContent).toBe("Tell me when it finishes");
  await act(async () => applyTerminalCommandEvent({ id: "web-1", code: 0, at: 2 }));
  expect(row()).toBeNull();
});

it("asks once, and a second click takes it back", async () => {
  runs("go test ./...");
  await open();
  expect(row()!.getAttribute("aria-current")).toBeNull();
  act(() => row()!.click());
  expect(h.set).toHaveBeenCalledWith("web", "web-1", true);
  expect(close).toHaveBeenCalled();

  act(() => root.unmount());
  root = createRoot(host);
  h.waiting.mockResolvedValueOnce(true);
  await open();
  expect(row()!.getAttribute("aria-current")).toBe("true");
  act(() => row()!.click());
  expect(h.set).toHaveBeenLastCalledWith("web", "web-1", false);
});

it("is left out for a computer that can't be asked", async () => {
  runs("go test ./...");
  h.waiting.mockRejectedValueOnce(new Error("command not permitted"));
  await open();
  expect(row()).toBeNull();
});
