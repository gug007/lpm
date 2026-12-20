// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { switchEfforts } from "../agentModelSwitch";
import { ComposerLevelSection } from "./ComposerLevelSection";

let container: HTMLDivElement;
let root: Root;

const levels = switchEfforts("claude", "opus");
const allowed = new Set(levels.map((l) => l.value));

function render(effort: string, running: string | null, onChoose: (effort: string) => void) {
  act(() =>
    root.render(
      <ComposerLevelSection
        idPrefix="t"
        cli="claude"
        modelName="Opus"
        levels={levels}
        allowed={allowed}
        effort={effort}
        running={running}
        onMouseDown={() => {}}
        onChoose={onChoose}
      />,
    ),
  );
}

const ultracode = () => container.querySelector<HTMLButtonElement>("#t-ultracode")!;
const filled = () =>
  Array.from(container.querySelectorAll("[role='group'] [role='menuitemradio']")).filter((b) =>
    b.querySelector(".bg-\\[var\\(--accent-cyan\\)\\]"),
  ).length;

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

describe("ComposerLevelSection's Ultracode switch", () => {
  it("turns a running session's Ultracode off without picking a level for it", () => {
    const onChoose = vi.fn();
    render("ultracode", "ultracode", onChoose);
    act(() => ultracode().click());
    expect(onChoose).toHaveBeenCalledWith("ultracode off");
  });

  it("turns it on from any level", () => {
    const onChoose = vi.fn();
    render("medium", "medium", onChoose);
    act(() => ultracode().click());
    expect(onChoose).toHaveBeenCalledWith("ultracode");
  });

  it("sends an agent not started yet back to its own level", () => {
    const onChoose = vi.fn();
    render("ultracode", null, onChoose);
    act(() => ultracode().click());
    expect(onChoose).toHaveBeenCalledWith("");
  });

  it("says Ultracode runs at any level and claims no step of the track", () => {
    render("ultracode", "ultracode", () => {});
    expect(container.textContent).toContain("at any level");
    expect(container.textContent).not.toContain("xhigh +");
    expect(filled()).toBe(0);
    render("high", "high", () => {});
    expect(filled()).toBe(3);
  });
});
