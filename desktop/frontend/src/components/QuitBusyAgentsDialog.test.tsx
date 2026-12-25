// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusyAgentPlace } from "../updateBusyAgents";
import { QuitBusyAgentsDialog } from "./QuitBusyAgentsDialog";

const on = { cancel: vi.fn(), quitNow: vi.fn(), whenDone: vi.fn(), stop: vi.fn() };
let root: Root;
let host: HTMLDivElement;

const place = (count: number): BusyAgentPlace => ({ key: "api", name: "api", count, asking: 0 });
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")];
const press = (label: string) => act(() => buttons().find((b) => b.textContent === label)!.click());

function ask(places: BusyAgentPlace[], canKeep: boolean) {
  act(() =>
    root.render(
      <QuitBusyAgentsDialog
        places={places}
        canKeep={canKeep}
        onCancel={on.cancel}
        onQuitNow={on.quitNow}
        onQuitWhenDone={on.whenDone}
        onStopEverything={on.stop}
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("QuitBusyAgentsDialog", () => {
  it("says Quit on both ways out where agents can keep running", () => {
    ask([place(3)], true);
    expect(document.querySelector("[role='dialog'] h3")?.textContent).toBe("Quit lpm while 3 agents are working?");
    expect(buttons().map((b) => b.textContent)).toEqual(["Cancel", "Stop all and quit", "Quit, keep them running"]);
    expect(document.activeElement?.textContent).toBe("Cancel");

    press("Quit, keep them running");
    expect(on.quitNow).toHaveBeenCalledTimes(1);
    press("Stop all and quit");
    expect(on.stop).toHaveBeenCalledTimes(1);
  });

  it("speaks of one agent as one", () => {
    ask([place(1)], true);
    expect(document.querySelector("[role='dialog'] h3")?.textContent).toBe("Quit lpm while an agent is working?");
    expect(buttons().at(-1)?.textContent).toBe("Quit, keep it running");
  });

  it("offers to wait where quitting ends them", () => {
    ask([place(2)], false);
    expect(buttons().map((b) => b.textContent)).toEqual(["Cancel", "Stop all and quit", "Quit when done"]);
    press("Stop all and quit");
    expect(on.stop).toHaveBeenCalledTimes(1);
    press("Quit when done");
    expect(on.whenDone).toHaveBeenCalledTimes(1);
  });
});
