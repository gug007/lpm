// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { useFold, type ConversationState } from "./conversationScope";
import { useConversationFind, type ConversationFind } from "./useConversationFind";

const place = { hold: () => {}, letGo: () => {}, moved: () => {} };
const scroller = { current: null as HTMLDivElement | null };
let host: HTMLDivElement;
let root: Root;
let find: ConversationFind;

function Work() {
  const [shown] = useFold("work:1");
  return <div>{shown && <p data-entry="step">the zebra is in the first piece</p>}</div>;
}

function Chat() {
  find = useConversationFind(scroller, null, place);
  return (
    <ConversationStateProvider value={{ revealed: find.searching } as ConversationState}>
      <div ref={scroller}>
        <Work />
        <p data-entry="last">the zebra again</p>
      </div>
    </ConversationStateProvider>
  );
}

const shown = () => find.matches.current[find.current - find.marked.current]?.startContainer.parentElement?.dataset.entry;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<Chat />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("finds words that come in all at once in what a fold holds", async () => {
  await act(async () => {
    find.show();
    find.search("zebra");
  });
  expect(find.count).toBe(2);
});

it("goes to the entry it's aimed at inside a fold", async () => {
  await act(async () => {
    find.show();
    find.search("zebra");
    find.aim({ entry: "step" });
  });
  expect(shown()).toBe("step");
});
