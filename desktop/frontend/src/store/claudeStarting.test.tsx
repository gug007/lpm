// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useClaudeStarting, useClaudeStartingAsk } from "./claudeStarting";

let root: Root;
let asks: boolean;

function Harness({ terminalId, reported }: { terminalId: string; reported: boolean }) {
  asks = useClaudeStartingAsk(terminalId, reported);
  return null;
}

const show = (terminalId: string, reported: boolean) =>
  act(() => root.render(<Harness terminalId={terminalId} reported={reported} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useClaudeStarting.setState({ terminals: {} });
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("useClaudeStartingAsk", () => {
  it("reads only a terminal a tab moved to, until something reports on it", () => {
    show("pty-2", false);
    expect(asks).toBe(false);

    act(() => useClaudeStarting.getState().begin("pty-2"));
    expect(asks).toBe(true);
    show("pty-3", false);
    expect(asks).toBe(false);

    show("pty-2", true);
    expect(asks).toBe(false);
    expect(useClaudeStarting.getState().terminals).toEqual({});
    show("pty-2", false);
    expect(asks).toBe(false);
  });
});
