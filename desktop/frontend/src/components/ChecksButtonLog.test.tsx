// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrCheck } from "../types";

const mocks = vi.hoisted(() => ({ open: vi.fn(), log: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => mocks.open(url) }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  CheckFailedLog: mocks.log,
}));

import { summarizeChecks } from "../prChecks";
import { ChecksButton } from "./ChecksButton";

const CHECKS: PrCheck[] = [
  { name: "test", workflow: "CI", state: "fail", url: "https://github.com/o/r/actions/runs/7/job/2" },
  { name: "Vercel", workflow: "", state: "fail", url: "https://vercel.com/o/r/1" },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  mocks.open.mockReset();
  mocks.log.mockReset();
});

const buttonByText = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

async function openMenu() {
  act(() =>
    root.render(
      <ChecksButton
        projectName="api"
        projectPath="/p"
        checks={CHECKS}
        summary={summarizeChecks(CHECKS)!}
        heading="Checks on #128"
        title="Checks"
        githubUrl="https://github.com/o/r/pull/128/checks"
        onRerun={() => {}}
        className=""
      >
        2 failing
      </ChecksButton>,
    ),
  );
  await act(async () => container.querySelector("button")!.click());
}

describe("ChecksButton's check logs", () => {
  it("opens a failed Actions job on why it failed, in place", async () => {
    mocks.log.mockResolvedValue({ step: "Run npm test", lines: ["FAIL src/cart.test.ts", "  Expected: 41.98"], more: true });
    await openMenu();
    await act(async () => buttonByText("test")!.click());
    expect(mocks.log).toHaveBeenCalledWith("/p", CHECKS[0].url);
    expect(mocks.open).not.toHaveBeenCalled();
    const log = document.querySelector('[aria-label="Log of Run npm test"]')!;
    expect(log.textContent).toContain("Expected: 41.98");
    expect(log.firstElementChild!.className).toContain("accent-red");
    expect(log.children[1].className).toBe("");
    expect(document.body.textContent).toContain("last 2 lines");
    act(() => buttonByText("Show the full log")!.click());
    expect(mocks.open).toHaveBeenCalledWith(CHECKS[0].url);
  });

  it("says why there's no log and tries again", async () => {
    mocks.log.mockRejectedValueOnce("GitHub has no log for this check yet. It may still be running.");
    mocks.log.mockResolvedValueOnce({ step: "Build", lines: ["done"], more: false });
    await openMenu();
    await act(async () => buttonByText("test")!.click());
    expect(document.body.textContent).toContain("It may still be running.");
    await act(async () => buttonByText("Try again")!.click());
    expect(document.querySelector('[aria-label="Log of Build"]')).not.toBeNull();
  });

  it("opens a check with no readable log on its own page", async () => {
    await openMenu();
    act(() => buttonByText("Vercel")!.click());
    expect(mocks.log).not.toHaveBeenCalled();
    expect(mocks.open).toHaveBeenCalledWith(CHECKS[1].url);
  });
});
