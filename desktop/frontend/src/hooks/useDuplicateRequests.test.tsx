// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DuplicateDraft } from "../duplicateDraft";
import { useDuplicateRequest } from "../store/duplicateRequest";
import { useDuplicateRequests } from "./useDuplicateRequests";

let root: Root;
const open = vi.fn();

function Harness() {
  useDuplicateRequests(open);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  open.mockClear();
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useDuplicateRequests", () => {
  it("opens the dialog once the asking keypress is over, and only once", () => {
    act(() => useDuplicateRequest.getState().ask("web", "worktree"));
    expect(open).not.toHaveBeenCalled();
    expect(useDuplicateRequest.getState().request).toBeNull();
    act(() => vi.runAllTimers());
    expect(open).toHaveBeenCalledExactlyOnceWith("web", "worktree", undefined);
  });

  it("hands back the dialog of a request that made nothing", () => {
    const draft = { count: 3 } as DuplicateDraft;
    act(() => useDuplicateRequest.getState().ask("web", "copy", draft));
    act(() => vi.runAllTimers());
    expect(open).toHaveBeenCalledExactlyOnceWith("web", "copy", draft);
  });
});
