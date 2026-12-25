// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}), EventsEmit: vi.fn() }));
vi.mock("../../bridge/commands", () => ({}));

import { ComposerActionsButton } from "./ComposerActionsButton";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root.render(
      <ComposerActionsButton enabledActions={[]} busy={false} canRun cliLabel="Claude" onRun={vi.fn()} onManage={vi.fn()} />,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const toggle = () => act(() => host.querySelector("button")!.click());
const field = () => document.querySelector<HTMLTextAreaElement>("textarea");

describe("Refine with AI", () => {
  it("puts the cursor in the instruction every time it opens, the first time too", () => {
    toggle();
    expect(field()).not.toBeNull();
    expect(document.activeElement).toBe(field());
    toggle();
    expect(field()).toBeNull();
    toggle();
    expect(document.activeElement).toBe(field());
  });
});
