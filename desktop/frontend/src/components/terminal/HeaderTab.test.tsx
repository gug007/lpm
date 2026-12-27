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

const mark = (name: string) => container.querySelector(`[role="img"][aria-label="${name}"]`);

it("ends an agent's name with the sidebar's mark, spoken with it", () => {
  show({ waiting: true });
  expect(mark("Needs you")).not.toBeNull();
  show({ error: true });
  expect(mark("Problem")).not.toBeNull();
  show({ done: true });
  expect(mark("Done")).not.toBeNull();
  show({ waiting: true, error: true, done: true });
  expect(container.querySelectorAll('[role="img"]')).toHaveLength(1);
  expect(mark("Needs you")).not.toBeNull();
});

it("leaves a working tab to its shimmer, and a quiet one bare", () => {
  show({ shimmer: true, done: true });
  expect(container.querySelector('[role="img"]')).toBeNull();
  show({});
  expect(container.querySelector('[role="img"]')).toBeNull();
});

it("shows an open tab in a pane out of focus by its name alone", () => {
  const classes = () => container.querySelector("button")!.className;
  show({ active: true });
  expect(classes()).toContain("--terminal-tab-active-bg");
  show({ active: true, quiet: true });
  expect(classes()).not.toContain("--terminal-tab-active-bg");
  const open = classes();
  expect(container.querySelector("[data-active-tab]")).not.toBeNull();
  show({ active: false, quiet: true });
  expect(classes()).not.toBe(open);
});

it("marks a fork in front of its name, without the word behind it", () => {
  const forkOf = { label: "Regenerate", at: 1 };
  show({ label: "Regenerate · fork 2", fork: forkOf, forkNumber: 2 });
  const fork = container.querySelector('[aria-label="Fork 2"]')!;
  const name = [...container.querySelectorAll("span")].find((s) => s.textContent === "Regenerate")!;
  expect(fork.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(container.textContent).not.toContain("· fork");
  show({ label: "Regenerate · fork 2", fork: forkOf, forkNumber: 2, shimmer: true });
  expect(container.querySelector(".sidebar-shimmer")?.textContent).toBe("2Regenerate");
  show({ label: "Experiment", fork: forkOf, forkNumber: 2 });
  expect(container.querySelector('[aria-label="Fork 2"]')).not.toBeNull();
  show({ label: "Regenerate" });
  expect(container.querySelector("[data-fork-number]")).toBeNull();
});
