// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepLeftPlace } from "../../conversation/leftPlace";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { KeptFolds } from "./keptFolds";
import { useLeftPlace } from "./useLeftPlace";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const look = vi.fn<ConversationFeed["look"]>();
const list = { items: [{ id: "new", kind: "text", text: "New" }], more: true, loaded: true };
let at: ReturnType<typeof useLeftPlace>;
let root: Root;

function Probe({ active = true }: { active?: boolean }) {
  at = useLeftPlace("tab", "term", "s", "normal", active, { list, look } as unknown as ConversationFeed);
  return null;
}
const draw = (active?: boolean) => act(async () => root.render(<Probe active={active} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  look.mockReset();
  keepLeftPlace("tab", { sessionId: "s", row: "old", entry: "old", top: 0, heights: new Map(), view: "normal", folds: new KeptFolds() });
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("opens as any other chat, saying nothing, when the place can't be loaded back to", async () => {
  look.mockRejectedValue(new Error("This isn't in the conversation any more."));
  await draw();
  expect(look).toHaveBeenCalledTimes(1);
  expect(at.reached).toBe(true);
});

it("gives up on a place that takes too long, and stops looking", async () => {
  look.mockReturnValue(new Promise(() => {}));
  await draw();
  expect(at.reached).toBe(false);
  const wanted = look.mock.calls[0][1]!;
  expect(wanted()).toBe(true);
  await act(async () => vi.advanceTimersByTime(3000));
  expect(at.reached).toBe(true);
  expect(wanted()).toBe(false);
});

it("stops looking while its project is out of sight, and looks again on return", async () => {
  look.mockReturnValue(new Promise(() => {}));
  await draw(true);
  const wanted = look.mock.calls[0][1]!;
  await draw(false);
  expect(wanted()).toBe(false);
  await act(async () => vi.advanceTimersByTime(10_000));
  expect(at.reached).toBe(false);
  await draw(true);
  expect(look).toHaveBeenCalledTimes(2);
  expect(at.left?.entry).toBe("old");
});
