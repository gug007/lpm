// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../diagnostics", () => ({ reportError: vi.fn() }));

import { interfaceDown, setInterfaceDown } from "../../interfaceDown";
import { ErrorBoundary } from "./ErrorBoundary";

let container: HTMLElement;
let root: Root;
let downAtCleanup: boolean[];

function Terminals({ crash }: { crash: boolean }) {
  useEffect(() => () => void downAtCleanup.push(interfaceDown()), []);
  if (crash) throw new Error("render failed");
  return <p>terminals</p>;
}

function App({ crash }: { crash: boolean }) {
  return (
    <ErrorBoundary onCatch={() => setInterfaceDown(true)} fallback={() => <p>recovery</p>}>
      <Terminals crash={crash} />
    </ErrorBoundary>
  );
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  downAtCleanup = [];
  setInterfaceDown(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  setInterfaceDown(false);
  vi.restoreAllMocks();
});

describe("ErrorBoundary", () => {
  it("calls onCatch before the crashed views clean up, so they can tell a crash from a close", async () => {
    await act(async () => root.render(<App crash={false} />));
    await act(async () => root.render(<App crash />));
    expect(container.textContent).toBe("recovery");
    expect(downAtCleanup).toEqual([true]);
  });

  it("leaves a view that closes normally to clean up as closed", async () => {
    await act(async () => root.render(<App crash={false} />));
    await act(async () => root.render(<p>elsewhere</p>));
    expect(downAtCleanup).toEqual([false]);
  });
});
