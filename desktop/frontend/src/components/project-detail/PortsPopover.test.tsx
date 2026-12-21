// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddPortForward, RemovePortForward } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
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
  vi.resetAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(
  props: Partial<ComponentProps<typeof PortsPopover>> = { suggestions: [21811] },
) {
  act(() =>
    root.render(
      <PortsPopover projectName="web-app" forwards={[]} suggestions={[]} onClose={() => {}} {...props} />,
    ),
  );
}

async function changeLocalPort(port: string) {
  act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Change local port"]')!.click());
  const input = document.querySelector<HTMLInputElement>("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, port);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
}

describe("PortsPopover suggestions", () => {
  it("leaves the local port to lpm when the suggestion is taken as it is", () => {
    render();
    const take = document.querySelector<HTMLButtonElement>('button[title="localhost:21811"]');
    act(() => take!.click());
    expect(forwardPortAndOpen).toHaveBeenCalledWith("web-app", 21811, 0);
  });

  it("asks for the local port the user typed", async () => {
    render();
    await changeLocalPort("4100");
    expect(forwardPortAndOpen).toHaveBeenCalledWith("web-app", 21811, 4100);
  });
});

describe("PortsPopover local port change", () => {
  const forwards = [{ remotePort: 5432, localPort: 15432 }] as ComponentProps<typeof PortsPopover>["forwards"];

  it("keeps the forward where it was when the new port is taken", async () => {
    vi.mocked(RemovePortForward).mockResolvedValue(undefined);
    vi.mocked(AddPortForward).mockImplementation(async (_project, remotePort, localPort) => {
      if (localPort === 3000) throw "localhost:3000 is already in use on this Mac";
      return { remotePort, localPort };
    });
    render({ forwards });
    await changeLocalPort("3000");
    expect(vi.mocked(AddPortForward).mock.calls).toEqual([
      ["web-app", 5432, 3000],
      ["web-app", 5432, 15432],
    ]);
    expect(toast.error).toHaveBeenCalledWith(
      "Remap :5432: localhost:3000 is already in use on this Mac. Still on localhost:15432.",
    );
  });

  it("leaves the forward alone when it can't be stopped", async () => {
    vi.mocked(RemovePortForward).mockRejectedValue("no such forward");
    render({ forwards });
    await changeLocalPort("3000");
    expect(AddPortForward).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Remap :5432: no such forward");
  });
});
