// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../../types";
import { StartInstallsBar } from "./StartInstallsBar";

let container: HTMLElement;
let root: Root;
const show = (installing: NonNullable<ProjectInfo["installing"]>) =>
  act(async () => root.render(<StartInstallsBar installing={installing} visible />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

it("names the command, for how long it runs, and why it has to", async () => {
  const at = new Date(2026, 11, 25, 9).getTime() / 1000;
  await show({ command: "pnpm install", startedAt: Date.now() - 72_000, cleaned: { at, freed: 720e6 } });
  expect(container.textContent).toBe(
    "Installing the packages first. They were cleaned on Friday to free 720 MB.pnpm install · 1m 12s",
  );
  await show({ command: "uv sync", startedAt: Date.now(), cleaned: { at: Date.now() / 1000, freed: 2e9 } });
  expect(container.textContent).toContain("They were cleaned today to free 2 GB.uv sync · 0s");
  await show({ command: "uv sync", startedAt: Date.now() });
  expect(container.textContent).toContain("They were cleaned to free space.");
});
