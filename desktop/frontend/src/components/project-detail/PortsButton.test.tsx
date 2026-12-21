// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PortsButton } from "./PortsButton";

vi.mock("./forwardPort", () => ({ forwardPortAndOpen: vi.fn() }));
vi.mock("../../portLinks", () => ({ openPortInLpm: vi.fn() }));
vi.mock("../ports/portsActions", () => ({ openPortsView: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({
  GetSuggestedPorts: () => Promise.resolve([]),
  ListPortForwards: () => Promise.resolve([]),
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<PortsButton projectName="web-app" />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const field = () => document.querySelector<HTMLInputElement>('input[placeholder="Remote"]');
const press = () => act(() => document.querySelector<HTMLButtonElement>('[aria-label="Forwarded ports"]')!.click());

it("keeps the panel inside a narrow window", () => {
  vi.stubGlobal("innerWidth", 700);
  const button = document.querySelector<HTMLButtonElement>('[aria-label="Forwarded ports"]')!;
  vi.spyOn(button.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(330, 20, 70, 32));
  press();
  const panel = field()!.closest<HTMLElement>("[data-row-menu]")!;
  expect(panel.style.position).toBe("fixed");
  expect(parseFloat(panel.style.left)).toBeGreaterThanOrEqual(0);
  expect(parseFloat(panel.style.left) + parseFloat(panel.style.width)).toBeLessThanOrEqual(700);
  vi.unstubAllGlobals();
});

it("closes on the button and on a click elsewhere, not on one inside", () => {
  press();
  act(() => void field()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  expect(field()).toBeTruthy();
  act(() => void document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  expect(field()).toBeNull();
  press();
  press();
  expect(field()).toBeNull();
});
