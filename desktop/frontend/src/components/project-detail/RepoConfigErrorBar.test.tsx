// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({ anyAvailable: true }));
vi.mock("../../hooks/useAIPicker", () => ({ useAIPicker: () => ai }));

import { RepoConfigErrorBar } from "./RepoConfigErrorBar";

let container: HTMLDivElement;
let root: Root;
const onOpen = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  ai.anyAvailable = true;
  onOpen.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (error: string, actions = false) =>
  act(() => root.render(<RepoConfigErrorBar problem={{ error, actions }} onOpen={onOpen} />));
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

it("says what is missing, and opens the file at the line or with AI", () => {
  show("did not find expected key at line 6 column 4, while parsing a block mapping");
  expect(container.textContent).toContain(
    "This repo's .lpm.yml doesn't load, so its services and actions are missing.",
  );
  act(() => button("Go to line 6")!.click());
  act(() => button("Fix with AI")!.click());
  expect(onOpen.mock.calls).toEqual([["line"], ["fix"]]);
});

it("doesn't call actions missing when the file still gives them", () => {
  show("services › web › port (line 4): needs a number", true);
  expect(container.textContent).toContain("so its services and profiles are missing.");
  expect(button("Go to line 4")).toBeDefined();
});

it("just opens the file when no line is known, and offers no AI without one", () => {
  ai.anyAvailable = false;
  show("invalid type: string, expected struct ProjectYaml");
  expect([...container.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Open the file"]);
});
