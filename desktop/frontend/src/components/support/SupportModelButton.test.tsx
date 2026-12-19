// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextPick, type AgentPick } from "../../support/supportPick";
import { SupportModelButton } from "./SupportModelButton";

vi.mock("../../hooks/useAgentModelCatalog", () => ({ useAgentModelCatalog: () => 0 }));

const SAVED: AgentPick = { cli: "claude", model: "opus", effort: "" };
let current: AgentPick;

function Host({ start }: { start: AgentPick }) {
  const [now, setNow] = useState(start);
  current = now;
  return (
    <SupportModelButton
      cli={now.cli === "codex" ? "codex" : "claude"}
      agent={{ ...now, installed: null, saved: SAVED, pick: (want) => setNow((p) => nextPick(p, want, SAVED)) }}
    />
  );
}

let container: HTMLDivElement;
let root: Root;

const trigger = () => container.querySelector("button")!;
const menu = () => document.querySelector<HTMLElement>("[role='menu']");
const item = (label: string) =>
  Array.from(menu()!.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === label || b.textContent?.startsWith(label),
  )!;
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => void document.body.dispatchEvent(event));
  return event;
};
const open = (start: AgentPick = SAVED) => {
  act(() => root.render(<Host start={start} />));
  click(trigger());
};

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

describe("SupportModelButton", () => {
  it("picks a model and keeps the menu open for its level, which closes it", () => {
    open();
    click(item("Fable"));
    expect(current.model).toBe("fable");
    expect(menu()).not.toBeNull();
    click(item("Extra High"));
    expect(current).toEqual({ cli: "claude", model: "fable", effort: "xhigh" });
    expect(menu()).toBeNull();
    expect(trigger().getAttribute("aria-label")).toBe("Model: Fable · Extra High");
  });

  it("leads with the agent's own default and marks the user's", () => {
    open();
    const rows = Array.from(menu()!.querySelectorAll("[id*='-model-']")).map((r) => r.textContent);
    expect(rows).toEqual(["Default", "Fable", "OpusYour default", "Sonnet", "Haiku"]);
    expect(menu()!.textContent).toContain("Starts with Opus");
    expect(menu()!.textContent).not.toContain("Running");
  });

  it("switches Ultracode on and back to the level it rides on", () => {
    open();
    click(item("Ultracode"));
    expect(current.effort).toBe("ultracode");
    click(trigger());
    click(item("Ultracode"));
    expect(current.effort).toBe("xhigh");
  });

  it("offers Haiku no Ultracode and says why", () => {
    open({ cli: "claude", model: "haiku", effort: "" });
    expect((item("Ultracode") as HTMLButtonElement).disabled).toBe(true);
    expect(menu()!.textContent).toContain("Not available on Haiku");
  });

  it("folds Codex's longer list", () => {
    open({ cli: "codex", model: "", effort: "" });
    const before = menu()!.querySelectorAll("[id*='-model-']").length;
    click(item("More models"));
    expect(menu()!.querySelectorAll("[id*='-model-']").length).toBeGreaterThan(before);
  });

  it("moves by arrow keys, and Enter then only closes it", () => {
    open({ cli: "claude", model: "", effort: "" });
    press("ArrowDown");
    press("ArrowRight");
    expect(current).toEqual({ cli: "claude", model: "fable", effort: "low" });
    expect(press("Enter").defaultPrevented).toBe(true);
    expect(menu()).toBeNull();
  });

  it("leaves Enter to the message when the menu wasn't used", () => {
    open();
    expect(press("Enter").defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
    expect(current).toEqual(SAVED);
  });
});
