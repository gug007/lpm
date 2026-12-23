// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionDone, ActionRunCapture } from "../../hooks/actionRunCapture";
import type { TestReport } from "../../testReport";
import { ActionRunCard } from "./ActionRunCard";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const FAILED: TestReport = {
  failedLabel: "1 failed, 1 not run",
  passedLabel: "3 passed",
  failures: [
    { name: "total › adds tax", file: "src/price.test.ts", line: 4, message: "expected 200 to be 210" },
    { name: "src/broken.test.ts", file: "src/broken.test.ts", message: "Cannot find './missing'", tag: "Not run" },
  ],
  passes: [
    { name: "src/ok.test.ts", count: 2 },
    { name: "src/price.test.ts", count: 1 },
  ],
  rerun: "npm test -- src/price.test.ts",
};

const ended = (done: ActionDone): ActionRunCapture => {
  const snap = { lines: ["Tests  1 failed | 3 passed (4)"], done, endedAt: Date.now() };
  return { snapshot: () => snap, subscribe: () => () => {}, dispose: () => {} };
};

let host: HTMLDivElement;
let root: Root;
const onRunFailed = vi.fn<(rerun: string) => void>();
const onOpenFailure = vi.fn();

beforeEach(() => {
  Element.prototype.animate ??= (() => ({ cancel: () => {} })) as unknown as Element["animate"];
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  onRunFailed.mockClear();
  onOpenFailure.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function mount(done: ActionDone) {
  act(() =>
    root.render(
      <ActionRunCard
        label="Run Tests"
        run={ended(done)}
        startedAt={Date.now()}
        onClose={() => {}}
        onRunAgain={() => {}}
        onRunFailed={onRunFailed}
        onOpenFailure={onOpenFailure}
      />,
    ),
  );
}

const card = () => document.querySelector<HTMLElement>("[data-action-run-card]")!;
const tabs = () => [...card().querySelectorAll<HTMLElement>('[role="tab"]')];
const picked = () => tabs().find((t) => t.ariaSelected === "true" || t.getAttribute("aria-selected") === "true")?.textContent;
const button = (text: string) => [...card().querySelectorAll("button")].find((b) => b.textContent === text);
const click = (el: HTMLElement | undefined) => act(() => el!.click());

describe("a run's tests on its card", () => {
  it("lists what failed first, with the output one tab away", () => {
    mount({ success: false, error: "exit status 1", tests: FAILED });
    expect(tabs().map((t) => t.textContent)).toEqual(["1 failed, 1 not run", "3 passed", "Output"]);
    expect(picked()).toBe("1 failed, 1 not run");
    expect(card().textContent).toContain("total › adds tax");
    expect(card().textContent).toContain("expected 200 to be 210");
    expect(card().textContent).toContain("Not run");
    expect(card().textContent).not.toContain("Tests  1 failed");

    click(tabs()[1]);
    expect(card().textContent).toContain("src/ok.test.ts2");

    click(tabs()[2]);
    expect(card().textContent).toContain("Tests  1 failed | 3 passed (4)");
  });

  it("opens a failure's file at its line", () => {
    mount({ success: false, tests: FAILED });
    click(button("src/price.test.ts:4"));
    expect(onOpenFailure).toHaveBeenCalledWith(FAILED.failures[0]);
  });

  it("runs only what failed with the report's command, and not without one", () => {
    mount({ success: false, tests: FAILED });
    click(button("Run failed only"));
    expect(onRunFailed).toHaveBeenCalledWith("npm test -- src/price.test.ts");

    mount({ success: false, tests: { ...FAILED, rerun: undefined } });
    expect(button("Run failed only")).toBeUndefined();
    expect(button("Run again")).toBeDefined();
  });

  it("shows the output of a run that failed with every test passing", () => {
    mount({ success: false, error: "exit status 1", tests: { ...FAILED, failedLabel: "", failures: [] } });
    expect(tabs().map((t) => t.textContent)).toEqual(["3 passed", "Output"]);
    expect(picked()).toBe("Output");
    expect(card().textContent).toContain("exit status 1");
  });

  it("stays as it was for a run with no tests", () => {
    mount({ success: false, error: "exit status 1" });
    expect(tabs()).toEqual([]);
    expect(card().textContent).toContain("Tests  1 failed | 3 passed (4)");
    expect(button("Copy output")).toBeDefined();
    expect(button("Show more")).toBeDefined();
  });
});
