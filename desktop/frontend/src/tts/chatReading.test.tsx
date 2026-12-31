// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ read: vi.fn(), lastAnswer: vi.fn() }));
vi.mock("../store/tts", () => ({ useTTSStore: { getState: () => ({ read: calls.read }) } }));
vi.mock("./readLastAnswer", () => ({ readLastAnswer: calls.lastAnswer }));

import { chatReader, useChatReader } from "./chatReading";
import { useNewestReply } from "./newestReply";

const ORIGIN = { projectName: "app", terminalId: "t1", label: "Queue" };
const SESSION = { provider: "claude", sessionId: "s1" } as const;

function Chat({ active, reply }: { active: boolean; reply: (() => void) | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  useChatReader(active, scroller, SESSION, () => ORIGIN);
  useNewestReply(scroller, "The queue retries twice.", reply);
  return (
    <>
      <div ref={scroller}>
        <p id="prompt">Check the queue</p>
        <div data-answer>
          <p id="answer">The queue retries twice.</p>
        </div>
      </div>
      <p id="outside">Elsewhere</p>
    </>
  );
}

let host: HTMLDivElement;
let root: Root;
const show = (active = true, reply: (() => void) | null = null) =>
  act(() => root.render(<Chat active={active} reply={reply} />));
const select = (id: string, from: number, to: number) => {
  const node = host.querySelector(id)!.firstChild!;
  document.getSelection()!.setBaseAndExtent(node, from, node, to);
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  document.getSelection()!.removeAllRanges();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("reads the words selected in an answer or a prompt", () => {
  show();
  select("#answer", 4, 17);
  chatReader("t1")!.read();
  expect(calls.read).toHaveBeenLastCalledWith({ text: "queue retries", parts: [0] }, null, ORIGIN);
  select("#prompt", 0, 5);
  chatReader("t1")!.read();
  expect(calls.read).toHaveBeenLastCalledWith({ text: "Check", parts: [0] }, null, ORIGIN);
});

it("reads the last reply with nothing selected in the chat", () => {
  const reply = vi.fn();
  show(true, reply);
  select("#outside", 0, 4);
  chatReader("t1")!.read();
  expect(reply).toHaveBeenCalledOnce();
  expect(calls.read).not.toHaveBeenCalled();
});

it("asks the agent's session for a last reply that isn't drawn", () => {
  show();
  chatReader("t1")!.read();
  expect(calls.lastAnswer).toHaveBeenCalledWith(SESSION, ORIGIN);
});

it("leaves the tab's terminal to the shortcut while the chat isn't shown", () => {
  show();
  expect(chatReader("t1")).toBeDefined();
  show(false);
  expect(chatReader("t1")).toBeUndefined();
});
