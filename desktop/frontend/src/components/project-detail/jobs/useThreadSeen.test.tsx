// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JobHistoryEntry, JobThread } from "../../../jobsFormat";
import { useThreadSeen } from "./useThreadSeen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ thread, onSeen }: { thread?: JobThread; onSeen?: (at: number) => void }) {
  useThreadSeen(thread, onSeen);
  return null;
}

const run: JobHistoryEntry = { at: 100, result: "completed", session: "s1" };
const reply = (at: number, unread?: boolean): JobHistoryEntry => ({
  at,
  result: "completed",
  resumed: "s1",
  ...(unread ? { unread: true } : {}),
});

let host: HTMLDivElement;
let root: Root;
const render = (thread?: JobThread, onSeen?: (at: number) => void) =>
  act(() => root.render(<Probe thread={thread} onSeen={onSeen} />));

beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("marks a reply read when it lands on the open page", async () => {
  const seen = vi.fn();
  await render({ root: run, replies: [] }, seen);
  expect(seen).not.toHaveBeenCalled();
  await render({ root: run, replies: [reply(200, true)] }, seen);
  expect(seen).toHaveBeenCalledWith(200);
  // The page refetching with the reply now read asks nothing more.
  await render({ root: run, replies: [reply(200)] }, seen);
  expect(seen).toHaveBeenCalledTimes(1);
});

it("leaves the reply unread while the page can't be seen", async () => {
  const seen = vi.fn();
  await render({ root: run, replies: [reply(200, true)] }, undefined);
  expect(seen).not.toHaveBeenCalled();
  await render({ root: run, replies: [reply(200, true)] }, seen);
  expect(seen).toHaveBeenCalledWith(200);
});
