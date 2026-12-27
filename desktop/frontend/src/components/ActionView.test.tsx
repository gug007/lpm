// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useActionRunMarks } from "../store/actionRunMarks";
import { useActionRuns } from "../store/actionRuns";
import type { ActionInfo } from "../types";
import { ActionView } from "./ActionView";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

const action = (name: string, over: Partial<ActionInfo> = {}) =>
  ({ name, label: name, cmd: "true", type: "", confirm: false, ...over }) as ActionInfo;
const tests = action("tests");
const db = action("db", { cmd: "", children: [action("db:migrate", { label: "Migrate" })] });

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useActionRuns.setState({ runs: {} });
  useActionRunMarks.setState({ marks: {} });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const onRun = vi.fn();
const show = (a: ActionInfo, size: "default" | "compact" | "zone" = "default") =>
  act(() => root.render(<ActionView action={a} size={size} onRun={onRun} scope="shop" />));
const run = (key: string, reopen?: () => void) =>
  act(() => useActionRuns.setState({ runs: { [key]: { label: "Migrate", startedAt: Date.now() - 72_000, reopen } } }));
const button = () => host.querySelector("button")!;
const spinner = () => host.querySelector<HTMLElement>('[aria-label$="Show its output"]');

for (const size of ["default", "compact", "zone"] as const) {
  it(`waits only for its own card in the ${size} size`, () => {
    show(tests, size);
    run("shop/lint");
    expect(button().disabled).toBe(false);
    run("shop/tests");
    expect(button().disabled).toBe(true);
    run("shop/tests", () => {});
    expect(button().disabled).toBe(false);
    expect(spinner()).not.toBeNull();
  });
}

it("says how long it has been running on hover", () => {
  show(tests);
  run("shop/tests", () => {});
  vi.useFakeTimers();
  act(() => {
    button().parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    vi.advanceTimersByTime(300);
  });
  vi.useRealTimers();
  expect(document.querySelector('[role="tooltip"]')?.textContent).toMatch(/^Running for 1m 1\ds Click to show its output$/);
});

it("carries the spinner and then the mark of a menu's item on the menu's button", () => {
  const reopen = vi.fn();
  show(db);
  run("shop/db:migrate", reopen);
  expect(button().disabled).toBe(false);
  act(() => spinner()!.click());
  expect(reopen).toHaveBeenCalledTimes(1);
  act(() => {
    useActionRuns.setState({ runs: {} });
    useActionRunMarks.setState({ marks: { "shop/db:migrate": { ok: true, at: 1 } } });
  });
  expect(host.querySelector('[aria-label="Last run passed"]')).not.toBeNull();
});
