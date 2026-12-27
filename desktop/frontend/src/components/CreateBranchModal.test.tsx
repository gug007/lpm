// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../../bridge/models";

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  error: vi.fn(),
  issues: vi.fn(async () => [] as object[]),
  create: vi.fn(),
}));

vi.mock("../../bridge/commands", () =>
  new Proxy({} as Record<string, unknown>, {
    has: () => true,
    get: (_t, prop: string) => {
      if (prop === "then") return undefined;
      if (prop === "OpenIssues") return mocks.issues;
      return prop === "GenerateBranchName" ? mocks.generate : vi.fn(() => Promise.resolve(null));
    },
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../notifications/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("../hooks/useBranchSearch", () => ({ useBranchSearch: () => null }));
vi.mock("../hooks/useAIPicker", () => ({
  useAIPicker: () => ({ anyAvailable: true, aiCLIs: {}, cliLabel: "Claude" }),
  aiRunPick: () => ({ cli: "claude", model: "", effort: "", fast: false }),
}));
vi.mock("../hooks/useAILimit", () => ({
  useAILimit: () => ({ stop: null, begin: vi.fn(), done: vi.fn(), fail: () => false }),
}));
vi.mock("./ui/AIPickerButton", () => ({
  AIPickerButton: ({ onGenerate }: { onGenerate: () => void }) => (
    <button type="button" data-generate onClick={onGenerate} />
  ),
}));
vi.mock("./InstructionsChip", () => ({ InstructionsChip: () => null }));
vi.mock("./BranchPicker", () => ({ BranchPicker: () => null }));

import { CreateBranchModal } from "./CreateBranchModal";

let container: HTMLDivElement;
let root: Root;

const show = () =>
  act(async () =>
    root.render(
      <CreateBranchModal
        open
        busy={false}
        projectName="web"
        projectPath="/code/web"
        status={{ branch: "main", uncommitted: 0 } as main.GitStatus}
        branches={[]}
        initialName="fix-login"
        onClose={() => {}}
        onCreate={mocks.create}
        onSwitch={() => {}}
      />,
    ),
  );

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await show();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  mocks.generate.mockReset();
  mocks.error.mockReset();
});

const name = () => document.querySelector<HTMLInputElement>('input[name="name"]')!.value;
const generated = async (answer: string) => {
  mocks.generate.mockResolvedValue(answer);
  await act(async () => document.querySelector<HTMLButtonElement>("[data-generate]")!.click());
};

describe("a branch name from AI", () => {
  it("goes into the field", async () => {
    await generated("Fix Login loop");
    expect(name()).toBe("fix-login-loop");
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it.each(["", "!!!"])("that holds no name (%j) says so and leaves what was typed", async (answer) => {
    await generated(answer);
    expect(name()).toBe("fix-login");
    expect(mocks.error).toHaveBeenCalledWith("AI sent back no branch name. Try again.");
  });
});

describe("From issue…", () => {
  const button = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text) || b.getAttribute("aria-label") === text);
  const click = (text: string) => act(async () => button(text)!.click());
  const ISSUE = { number: 431, title: "Retry failed webhooks", url: "", author: "", labels: [], branch: "431-retry-failed-webhooks" };
  const reopen = async (issues: object[]) => {
    act(() => root.unmount());
    root = createRoot(container);
    mocks.issues.mockResolvedValue(issues);
    await show();
  };

  it("is there only when the repository has open issues", async () => {
    expect(button("From issue…")).toBeUndefined();
    await reopen([ISSUE]);
    expect(button("From issue…")).toBeTruthy();
  });

  it("names the branch after the issue, and links it", async () => {
    await reopen([ISSUE]);
    await click("From issue…");
    await click("Retry failed webhooks");
    expect(name()).toBe("431-retry-failed-webhooks");
    expect(document.body.textContent).toContain("Its pull request closes #431.");
    await click("Create and checkout");
    expect(mocks.create).toHaveBeenCalledWith("431-retry-failed-webhooks", undefined, 431);
  });

  it("lets go of the issue, and of the name it gave", async () => {
    await reopen([ISSUE]);
    await click("From issue…");
    await click("Retry failed webhooks");
    await click("Don't start from this issue");
    expect(name()).toBe("");
    expect(document.body.textContent).not.toContain("closes #431");
  });
});
