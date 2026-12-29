// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AccountProject } from "../accountProjects";
import { AccountProjectsMenu } from "./AccountProjectsMenu";

const project = (name: string, on = false, uses = "Same as Settings"): AccountProject => ({ name, label: name, on, uses });

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (projects: AccountProject[], onToggle = vi.fn()) => {
  act(() => root.render(<AccountProjectsMenu account="Work" projects={projects} onToggle={onToggle} />));
  return onToggle;
};
const trigger = () => host.querySelector("button")!;
const list = () => document.querySelector('[role="dialog"]');
const rows = () => [...(list()?.querySelectorAll("button") ?? [])];
const key = (el: Element, name: string) =>
  act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));

it("counts the projects, or says there are none yet", () => {
  render([project("api")]);
  expect(trigger().textContent).toBe("No projects yet");
  render([project("shop", true), project("api")]);
  expect(trigger().textContent).toBe("1 project");
  render([project("shop", true), project("api", true)]);
  expect(trigger().textContent).toBe("2 projects");
});

it("lists its own first, names what the others use, and toggles them", () => {
  const onToggle = render([project("api"), project("docs", false, "Client"), project("shop", true)]);
  act(() => trigger().click());
  expect(rows().map((r) => r.textContent)).toEqual(["shop", "apiSame as Settings", "docsClient"]);
  expect(rows().map((r) => r.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
  act(() => rows()[2].click());
  expect(onToggle).toHaveBeenCalledWith("docs", true);
  act(() => rows()[0].click());
  expect(onToggle).toHaveBeenLastCalledWith("shop", false);
  render([project("api"), project("docs", true), project("shop")]);
  expect(rows().map((r) => r.textContent)).toEqual(["shopSame as Settings", "apiSame as Settings", "docs"]);
});

it("works from the keyboard and closes with Escape", () => {
  render([project("shop", true), project("api")]);
  act(() => trigger().click());
  key(trigger(), "ArrowDown");
  expect(document.activeElement).toBe(rows()[0]);
  key(rows()[0], "ArrowDown");
  expect(document.activeElement).toBe(rows()[1]);
  key(rows()[1], "Escape");
  expect(list()).toBeNull();
  expect(document.activeElement).toBe(trigger());
});

it("leaves Escape to a question a tick brought up", () => {
  render([project("shop")]);
  act(() => trigger().click());
  const question = document.body.appendChild(document.createElement("div"));
  question.setAttribute("data-modal-overlay", "true");
  key(rows()[0], "Escape");
  expect(list()).not.toBeNull();
  question.remove();
});

it("finds a project by name in a long list", () => {
  render(Array.from({ length: 9 }, (_, i) => project(`app-${i + 1}`)));
  act(() => trigger().click());
  const input = list()!.querySelector("input")!;
  expect(document.activeElement).toBe(input);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "app-7");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(rows().map((r) => r.textContent)).toEqual(["app-7Same as Settings"]);
});
