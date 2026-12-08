// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConversationTrayMain } from "./ConversationTrayMain";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (step?: string) =>
  act(() =>
    root.render(<ConversationTrayMain step={step} tally="1 working" current onMain={() => {}} onFold={() => {}} />),
  );

describe("ConversationTrayMain", () => {
  it("says what main is at unless the chat's own line does", () => {
    show("Waiting on 3 agents");
    expect(container.querySelector('[aria-label="main: Waiting on 3 agents"]')?.textContent).toContain("· Waiting on 3 agents");
    show();
    expect(container.querySelector('[aria-label="main"]')?.textContent).toBe("●main");
  });
});
