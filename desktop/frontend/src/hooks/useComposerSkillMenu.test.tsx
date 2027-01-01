// @vitest-environment happy-dom
import { act, useRef, type KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlashCommand } from "../slashCommands";
import { useComposerSkillMenu } from "./useComposerSkillMenu";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const skill = (name: string, argumentHint = ""): SlashCommand => ({
  name,
  description: "",
  argumentHint,
  source: "lpm",
  scope: "project",
});
const SKILLS = { commands: [skill("fix-ticket", "<ticket>"), skill("review-changes")] };

let menu: ReturnType<typeof useComposerSkillMenu>;
let field: HTMLDivElement;
function Probe({ skills = SKILLS }: { skills?: typeof SKILLS }) {
  const ref = useRef<HTMLDivElement>(null);
  menu = useComposerSkillMenu(ref, skills, () => {});
  return <div ref={(el) => void ((ref.current = el), el && (field = el))} contentEditable suppressContentEditableWarning />;
}

const host = document.createElement("div");
const root = createRoot(host);
const type = (text: string) =>
  act(() => {
    field.textContent = text;
    window.getSelection()?.collapse(field.firstChild ?? field, text.length);
    menu.update();
  });
const press = (key: string, more: Partial<KeyboardEvent> = {}) => {
  const e = { key, preventDefault: vi.fn(), stopPropagation: vi.fn(), nativeEvent: {}, ...more };
  let taken = false;
  act(() => void (taken = menu.onKeyDown(e as unknown as KeyboardEvent<HTMLDivElement>)));
  return taken;
};
const names = () => menu.open?.items.map((c) => c.name) ?? [];

beforeEach(() => {
  document.body.append(host);
  act(() => root.render(<Probe />));
});
afterEach(() => act(() => root.render(null)));

describe("useComposerSkillMenu", () => {
  it("lists the skills once a slash starts the prompt", () => {
    type("/");
    expect(names()).toEqual(["fix-ticket", "review-changes"]);
    type("/rev");
    expect(names()).toEqual(["review-changes"]);
    type("Run /rev");
    expect(names()).toEqual([]);
    type("/nothing-here");
    expect(menu.open).toBeNull();
  });

  it("moves with the arrows and closes on Escape", () => {
    type("/");
    press("ArrowDown");
    press("ArrowDown");
    expect(menu.open?.index).toBe(1);
    expect(press("Escape")).toBe(true);
    expect(menu.open).toBeNull();
    expect(press("Enter")).toBe(false);
  });

  it("leaves the editor's own ⌘↵ alone", () => {
    type("/");
    expect(press("Enter", { metaKey: true })).toBe(false);
  });

  it("shows what a skill asks for until it is typed", () => {
    type("/fix-ticket ");
    expect(menu.hint?.text).toBe("<ticket>");
    type("/fix-ticket LPM-1");
    expect(menu.hint).toBeNull();
    type("/review-changes ");
    expect(menu.hint).toBeNull();
  });

  it("knows a skill's name from any other", () => {
    expect(menu.isSkill("fix-ticket")).toBe(true);
    expect(menu.isSkill("compact")).toBe(false);
  });
});
