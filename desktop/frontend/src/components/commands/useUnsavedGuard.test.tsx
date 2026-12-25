// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUnsavedGuard } from "./useUnsavedGuard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let guard: ReturnType<typeof useUnsavedGuard<string>>;
const save = vi.fn<() => Promise<string | null>>();
const next = vi.fn();

function Harness(props: { dirty: boolean; ready?: () => Promise<boolean> }) {
  guard = useUnsavedGuard<string>({ save, ...props });
  return null;
}
const show = (dirty: boolean, ready?: () => Promise<boolean>) => act(() => root.render(<Harness dirty={dirty} ready={ready} />));

beforeEach(() => {
  root = createRoot(document.createElement("div"));
  save.mockReset();
  next.mockReset();
});
afterEach(() => act(() => root.unmount()));

describe("leaving an edit", () => {
  it("goes on at once from a clean editor", () => {
    show(false);
    act(() => guard.leave(next));
    expect(guard.asking).toBe(false);
    expect(next).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("saves first and then goes, with what the save wrote", async () => {
    show(true);
    save.mockResolvedValue("wrote");
    act(() => guard.leave(next));
    expect(guard.asking).toBe(true);
    expect(next).not.toHaveBeenCalled();
    await act(async () => guard.saveAndLeave());
    expect(guard.asking).toBe(false);
    expect(next).toHaveBeenCalledExactlyOnceWith("wrote");
  });

  it("stays when the save fails, and a later save doesn't go there on its own", async () => {
    show(true);
    save.mockResolvedValueOnce(null).mockResolvedValueOnce("wrote");
    act(() => guard.leave(next));
    await act(async () => guard.saveAndLeave());
    expect(guard.saving).toBe(false);
    await act(async () => guard.save());
    expect(next).not.toHaveBeenCalled();
  });

  it("stays, unsaved, when what the save asks first is turned down", async () => {
    show(true, () => Promise.resolve(false));
    act(() => guard.leave(next));
    await act(async () => guard.saveAndLeave());
    expect(save).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("goes without saving on Discard, and nowhere on Cancel", () => {
    show(true);
    act(() => guard.leave(next));
    act(() => guard.cancel());
    expect(next).not.toHaveBeenCalled();
    act(() => guard.leave(next));
    act(() => guard.discard());
    expect(save).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("waits for a save already under way instead of asking", async () => {
    show(true);
    let done!: (v: string) => void;
    save.mockReturnValue(new Promise((r) => (done = r)));
    act(() => guard.save());
    await act(async () => {});
    act(() => guard.leave(next));
    expect(guard.asking).toBe(false);
    await act(async () => done("wrote"));
    expect(next).toHaveBeenCalledExactlyOnceWith("wrote");
  });
});
