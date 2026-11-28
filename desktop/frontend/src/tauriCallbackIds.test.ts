import { describe, expect, it, vi } from "vitest";
import { keepTauriCallbackIdsUnique } from "./tauriCallbackIds";

function fakeWindow(live: number[], draws: number[]) {
  const getRandomValues = vi.fn<Crypto["getRandomValues"]>((array) => {
    if (array instanceof Uint32Array) array[0] = draws.shift() ?? 0;
    return array;
  });
  const callbacks = new Map(live.map((id) => [id, () => {}]));
  const target = { crypto: { getRandomValues }, __TAURI_INTERNALS__: { callbacks } } as unknown as Window;
  return { target, getRandomValues };
}

describe("keepTauriCallbackIdsUnique", () => {
  it("redraws a callback id that is still live", () => {
    const w = fakeWindow([7, 8], [7, 8, 9]);
    keepTauriCallbackIdsUnique(w.target);
    expect(w.target.crypto.getRandomValues(new Uint32Array(1))[0]).toBe(9);
    expect(w.getRandomValues).toHaveBeenCalledTimes(3);
  });

  it("draws once for a free id and for any other array", () => {
    const w = fakeWindow([7], [5, 7]);
    keepTauriCallbackIdsUnique(w.target);
    expect(w.target.crypto.getRandomValues(new Uint32Array(1))[0]).toBe(5);
    expect(w.target.crypto.getRandomValues(new Uint32Array(2))[0]).toBe(7);
    w.target.crypto.getRandomValues(new Uint8Array(16));
    expect(w.getRandomValues).toHaveBeenCalledTimes(3);
  });

  it("leaves crypto alone outside Tauri", () => {
    const crypto = { getRandomValues: vi.fn() };
    const original = crypto.getRandomValues;
    keepTauriCallbackIdsUnique({ crypto } as unknown as Window);
    expect(crypto.getRandomValues).toBe(original);
  });
});
