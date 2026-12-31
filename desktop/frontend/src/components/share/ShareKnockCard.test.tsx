// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("../../store/tabShares", () => ({ viaName: () => "a browser" }));

import { ShareKnockCard } from "./ShareKnockCard";
import { SharePersonRow } from "./SharePersonRow";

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

const card = (canType: boolean) =>
  act(() =>
    root.render(
      <ShareKnockCard
        waiting={{ id: "w1", name: "Ben", via: "browser" } as never}
        label="Claude"
        home="docs-site"
        canType={canType}
        more={0}
        onDeny={vi.fn()}
        onLetIn={vi.fn()}
        onLater={vi.fn()}
      />,
    ),
  );

it("says when letting someone in hands them the keyboard", () => {
  card(true);
  expect(container.textContent).toContain("Let in gives Ben the keyboard in this tab");
  card(false);
  expect(container.textContent).not.toContain("the keyboard");
});

it("names the project the tab is in, all of it on hover", () => {
  card(false);
  const line = container.querySelector('[title="From a browser · Claude in docs-site"]');
  expect(line?.textContent).toBe("From a browser · Claude in docs-site");
  expect(line?.className).toContain("truncate");
});

it("keeps the request to type short beside a long name", () => {
  const onSetCanType = vi.fn();
  act(() =>
    root.render(
      <SharePersonRow
        guest={{ id: "g1", name: "Marko Petrovic", via: "browser", connected: true, canType: false, asked: true } as never}
        typingNow={false}
        busy={false}
        onSetCanType={onSetCanType}
        onDeclineAsk={vi.fn()}
        onRemove={vi.fn()}
      />,
    ),
  );
  expect(container.textContent).toContain("Watching · browser");
  expect(container.textContent).toContain("Asks to type");
  const allow = container.querySelector<HTMLButtonElement>('[aria-label="Let Marko Petrovic type"]')!;
  expect(allow.textContent).toBe("Allow");
  act(() => allow.click());
  expect(onSetCanType).toHaveBeenCalledWith(true);
});
