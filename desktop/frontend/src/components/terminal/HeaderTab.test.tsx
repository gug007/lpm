// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Terminal } from "lucide-react";
import { HeaderTab } from "./HeaderTab";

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

const show = (props: Partial<React.ComponentProps<typeof HeaderTab>>) =>
  act(() =>
    root.render(<HeaderTab label="Server" icon={<Terminal data-icon />} active={false} onClick={vi.fn()} onClose={vi.fn()} {...props} />),
  );
const pin = () => container.querySelector('[aria-label="Pinned (right-click to unpin)"]');

it("shows a pin after a pinned tab's name, and keeps its own icon on hover", () => {
  show({ pinned: true });
  const name = [...container.querySelectorAll("span")].find((s) => s.textContent === "Server")!;
  expect(name.compareDocumentPosition(pin()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(container.innerHTML).not.toContain("group-hover:hidden");
});

it("swaps the icon for a close button on any other tab", () => {
  show({});
  expect(pin()).toBeNull();
  expect(container.innerHTML).toContain("group-hover:hidden");
});

it("colors a tab's state for the terminal it sits on, not for the app theme", () => {
  show({ waiting: true });
  expect(container.querySelector("button")!.classList.contains("terminal-accents")).toBe(true);
  show({ done: true });
  expect(container.innerHTML).toContain("--accent-blue-text");
});
