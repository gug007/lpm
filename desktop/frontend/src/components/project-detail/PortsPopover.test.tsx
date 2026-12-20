// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortsPopover } from "./PortsPopover";

const forwardPortAndOpen = vi.hoisted(() => vi.fn());
vi.mock("./forwardPort", () => ({ forwardPortAndOpen }));
vi.mock("../../portLinks", () => ({ openPortInLpm: vi.fn() }));
vi.mock("../ports/portsActions", () => ({ openPortsView: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../bridge/commands", () => ({
  AddPortForward: vi.fn(),
  ClearPortSuggestions: vi.fn(),
  DismissPortSuggestion: vi.fn(),
  RemovePortForward: vi.fn(),
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  forwardPortAndOpen.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render() {
  act(() =>
    root.render(
      <PortsPopover projectName="web-app" forwards={[]} suggestions={[21811]} onClose={() => {}} />,
    ),
  );
}

describe("PortsPopover suggestions", () => {
  it("leaves the local port to lpm when the suggestion is taken as it is", () => {
    render();
    const take = host.querySelector<HTMLButtonElement>('button[title="localhost:21811"]');
    act(() => take!.click());
    expect(forwardPortAndOpen).toHaveBeenCalledWith("web-app", 21811, 0);
  });

  it("asks for the local port the user typed", () => {
    render();
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Change local port"]')!.click());
    const input = host.querySelector<HTMLInputElement>("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "4100");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(forwardPortAndOpen).toHaveBeenCalledWith("web-app", 21811, 4100);
  });
});
