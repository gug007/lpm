// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ActionPreview } from "./ActionPreview";

const beside = vi.hoisted(() => ({ value: false }));
vi.mock("../../hooks/useMediaQuery", () => ({ useMediaQuery: () => beside.value }));

let container: HTMLDivElement;
let root: Root;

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

const show = (name = "Deploy") =>
  act(() =>
    root.render(
      <ActionPreview
        name={name}
        emoji=""
        color=""
        shape="button"
        options={[]}
        runMode="background"
        reuse={false}
        confirm={false}
        cmd="npm run deploy"
        display="header"
        hoveredHint={null}
      />,
    ),
  );
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

it("is one line in a narrow window, and opens the full picture and closes it again", () => {
  beside.value = false;
  show();
  expect(container.textContent).toContain("Click Deploy in the header to run npm run deploy quietly in the background.");
  expect(container.querySelector("aside")).toBeNull();

  act(() => button("Preview")!.click());
  expect(container.querySelector("aside")).not.toBeNull();
  act(() => button("Close preview")!.click());
  expect(container.querySelector("aside")).toBeNull();

  act(() => button("Preview")!.click());
  act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(container.querySelector("aside")).toBeNull();
});

it("says where the action will show before it has a name", () => {
  beside.value = false;
  show("");
  expect(container.textContent).toContain("Your action appears here.");
});

it("stays beside the form in a wide one", () => {
  beside.value = true;
  show();
  expect(container.querySelector("aside")).not.toBeNull();
  expect(button("Preview")).toBeUndefined();
});
