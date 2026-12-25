// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));

import { FooterCompactContext, useIsCompactFooter } from "../hooks/useFooterCompact";
import { syncAction } from "../syncAction";
import { BranchButton } from "./BranchButton";
import { SyncButton } from "./SyncButton";

const BRANCH = "feat/billing-flow-v2";

let container: HTMLDivElement;
let root: Root;
let width = 0;
let resized: () => void = () => {};

function Footer() {
  const ref = useRef<HTMLDivElement>(null);
  const compact = useIsCompactFooter(ref);
  return (
    <div ref={ref} data-row>
      <FooterCompactContext.Provider value={compact}>
        <SyncButton action={syncAction(2, 0)!} busy={false} onClick={() => {}} />
        <BranchButton
          branch={BRANCH}
          open={false}
          busy={false}
          onToggle={() => {}}
          commits={[]}
          onOpenCommit={() => {}}
          onViewHistory={() => {}}
        />
      </FooterCompactContext.Provider>
    </div>
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function at(px: number) {
  width = px;
  act(() => resized());
  const [push, branch] = [...container.querySelectorAll("button")];
  return { push, branch: branch.querySelector("span")! };
}

describe("footer buttons", () => {
  it("say it in full while the footer is wide", () => {
    width = 900;
    act(() => root.render(<Footer />));
    const { push, branch } = at(900);
    expect(push.textContent).toBe("Push 2");
    expect(branch.textContent).toBe("feat/bil…ng-flow-v2");
  });

  it("shorten in a narrow column, with the full words in their tooltips", () => {
    width = 900;
    act(() => root.render(<Footer />));
    const { push, branch } = at(340);
    expect(push.textContent).toBe("2");
    expect(push.title).toBe("Push 2 commits");
    expect(push.getAttribute("aria-label")).toBe("Push 2 commits");
    expect([...branch.textContent!]).toHaveLength(12);
    expect(branch.title).toBe(BRANCH);
  });

  it("stay as they were while the footer is off screen", () => {
    width = 900;
    act(() => root.render(<Footer />));
    expect(at(0).push.textContent).toBe("Push 2");
  });
});
