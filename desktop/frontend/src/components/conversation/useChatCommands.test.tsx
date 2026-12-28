// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PromptItem } from "../../conversation/types";

const readStatus = vi.hoisted(() => vi.fn(() => Promise.resolve([])));
vi.mock("../../conversation/readStatus", () => ({ readStatus }));
const info = vi.hoisted(() => vi.fn());
vi.mock("../../notifications/toast", () => ({ toast: { info } }));

const { runChatCommand } = await import("../../conversation/chatCommands");
const { isDriven } = await import("../../conversation/driving");
const { useChatCommands } = await import("./useChatCommands");

let root: Root;
let picking = false;

function Harness({ rewind }: { rewind?: (item: PromptItem) => void }) {
  picking = useChatCommands({ terminalId: "t1", active: true, rewind }).picking;
  return null;
}

const draw = (rewind?: (item: PromptItem) => void) => act(() => root.render(<Harness rewind={rewind} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  info.mockClear();
});

describe("useChatCommands", () => {
  it("keeps /rewind in the composer while a turn is under way", () => {
    draw(undefined);
    let result: ReturnType<typeof runChatCommand> = null;
    act(() => void (result = runChatCommand("t1", "/rewind")));
    expect(result).toBe("kept");
    expect(picking).toBe(false);
    expect(info).toHaveBeenCalledWith("Claude is still working. Rewind once it's done.");
  });

  it("closes the list when a turn starts, so it doesn't come back when the turn ends", () => {
    const rewind = vi.fn();
    draw(rewind);
    act(() => void runChatCommand("t1", "/rewind"));
    expect(picking).toBe(true);
    draw(undefined);
    expect(picking).toBe(false);
    draw(rewind);
    expect(picking).toBe(false);
  });

  it("has the terminal to itself while it reads /status, and gives it back", async () => {
    const seen: boolean[] = [];
    readStatus.mockImplementation(async () => {
      seen.push(isDriven("t1"), isDriven("t2"));
      return [];
    });
    draw(undefined);
    await act(async () => void runChatCommand("t1", "/status"));
    expect(seen).toEqual([true, false]);
    expect(isDriven("t1")).toBe(false);
  });
});
