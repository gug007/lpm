// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrCheck } from "../types";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  UsualCheckTimes: vi.fn(async () => [{ workflow: "Tests", name: "unit", seconds: 118 }]),
}));

import { summarizeChecks } from "../prChecks";
import { ChecksButton } from "./ChecksButton";

const at = (secondsAgo: number) => new Date(Date.now() - secondsAgo * 1000).toISOString();
const passed = (name: string, workflow: string): PrCheck => ({
  name,
  workflow,
  state: "pass",
  url: "https://example.com",
  startedAt: at(100),
  completedAt: at(78),
});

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
});

async function menuText(checks: PrCheck[]): Promise<string> {
  act(() =>
    root.render(
      <ChecksButton
        projectName="api"
        projectPath="/p"
        checks={checks}
        summary={summarizeChecks(checks)!}
        heading="Checks on #128"
        title="Checks"
        githubUrl="https://github.com/o/r/pull/128/checks"
        onRerun={() => {}}
        className=""
      >
        open
      </ChecksButton>,
    ),
  );
  await act(async () => container.querySelector("button")!.click());
  return document.body.textContent ?? "";
}

describe("ChecksButton", () => {
  it("shows a running check's time against the usual one, and what has passed", async () => {
    const unit: PrCheck = { name: "unit", workflow: "Tests", state: "pending", url: "https://example.com", startedAt: at(80) };
    const text = await menuText([unit, passed("Vercel", "")]);
    expect(text).toContain("1 of 2 passed");
    expect(text).toMatch(/1m 2\ds, usually 2m/);
    expect(text).toContain("Passed in 22s");
  });

  it("leaves the workflow out while there is only one, whatever has none", async () => {
    expect(await menuText([passed("unit", "Tests"), passed("Vercel", "")])).not.toContain("Tests");
  });

  it("names the workflows when there are several", async () => {
    const text = await menuText([passed("unit", "Tests"), passed("preview", "Deploy")]);
    expect(text).toContain("Tests");
    expect(text).toContain("Deploy");
  });
});
