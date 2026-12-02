import { afterEach, describe, expect, it } from "vitest";
import { useAppStore } from "./store/app";
import { inUseElsewhere, useTerminalsInUse } from "./terminalInUse";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

describe("inUseElsewhere", () => {
  const detached = useAppStore.getState().detached;

  afterEach(() => {
    useTerminalsInUse.setState({ byWindow: {} });
    useAppStore.setState({ detached });
  });

  const report = (window: string, projectName: string, terminalId: string | null) =>
    useTerminalsInUse.setState((s) => ({ byWindow: { ...s.byWindow, [window]: { window, projectName, terminalId } } }));

  it("counts the tab a detached window is in while its project stays detached", () => {
    useAppStore.setState({ detached: new Set(["web"]) });
    report("detached:web", "web", "t1");
    expect(inUseElsewhere("web", "t1")).toBe(true);
    expect(inUseElsewhere("web", "t2")).toBe(false);

    useAppStore.setState({ detached: new Set() });
    expect(inUseElsewhere("web", "t1")).toBe(false);
  });

  it("lets a tab go once its window reports none", () => {
    useAppStore.setState({ detached: new Set(["web"]) });
    report("detached:web", "web", "t1");
    report("detached:web", "web", null);
    expect(inUseElsewhere("web", "t1")).toBe(false);
  });

  it("counts the quick terminal's tab", () => {
    report("quick-terminal", GLOBAL_TERMINALS_KEY, "q1");
    expect(inUseElsewhere(GLOBAL_TERMINALS_KEY, "q1")).toBe(true);
  });
});
