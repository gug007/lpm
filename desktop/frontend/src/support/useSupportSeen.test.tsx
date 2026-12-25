// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_DONE, STATUS_ERROR, STATUS_RUNNING, STATUS_WAITING, type StatusEntry } from "../types";

const clear = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../bridge/commands", () => ({ ClearStatus: clear, GetProject: vi.fn() }));

import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { useSupportSeen } from "./useSupportSeen";

let root: Root;
let focused: boolean;
let hidden: boolean;

function Window({ onScreen }: { onScreen: boolean }) {
  useSupportSeen(onScreen ? "t9" : null);
  return null;
}

const show = (onScreen: boolean) => act(async () => root.render(<Window onScreen={onScreen} />));
const agent = (value: string, paneID = "t9") =>
  act(async () =>
    useGlobalAgentStatus.setState({
      entries: [{ key: `claude_code_${paneID}`, value, paneID, priority: 0, timestamp: 1 } as StatusEntry],
    }),
  );
const touch = (event: string) => act(async () => void window.dispatchEvent(new Event(event)));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  clear.mockClear();
  focused = true;
  hidden = false;
  vi.spyOn(document, "hasFocus").mockImplementation(() => focused);
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  useGlobalAgentStatus.setState({ entries: [], seen: [] });
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe("useSupportSeen", () => {
  it.each([STATUS_DONE, STATUS_ERROR])("clears %s when the window opens on it", async (value) => {
    await show(false);
    await agent(value);
    await touch("pointerdown");
    expect(clear).not.toHaveBeenCalled();

    await show(true);
    expect(clear.mock.calls).toEqual([[GLOBAL_TERMINALS_KEY, "t9", value]]);
  });

  it.each(["pointerdown", "keydown", "wheel"])("clears a finish that lands on the open window at the next %s", async (event) => {
    await show(true);
    await agent(STATUS_RUNNING);
    await agent(STATUS_DONE);
    expect(clear).not.toHaveBeenCalled();

    await touch(event);
    expect(clear.mock.calls).toEqual([[GLOBAL_TERMINALS_KEY, "t9", STATUS_DONE]]);
  });

  it("keeps the mark while lpm is behind another app or minimized, until the user is back", async () => {
    focused = false;
    await agent(STATUS_DONE);
    await show(true);
    await touch("wheel");
    focused = true;
    hidden = true;
    await touch("wheel");
    expect(clear).not.toHaveBeenCalled();

    hidden = false;
    await touch("pointerdown");
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("keeps the mark once the window is closed or steps aside", async () => {
    await show(true);
    await show(false);
    await agent(STATUS_DONE);
    await touch("pointerdown");
    expect(clear).not.toHaveBeenCalled();
  });

  it("leaves a question, a turn at work and other tabs' agents alone", async () => {
    for (const [value, pane] of [[STATUS_WAITING, "t9"], [STATUS_RUNNING, "t9"], [STATUS_DONE, "t1"]]) {
      await show(false);
      await agent(value, pane);
      await show(true);
      await touch("pointerdown");
    }
    expect(clear).not.toHaveBeenCalled();
  });
});
