// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../../bridge/models";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), error: vi.fn() }));

vi.mock("../../bridge/commands", () =>
  new Proxy({} as Record<string, unknown>, {
    has: () => true,
    get: (_t, prop: string) => {
      if (prop === "then") return undefined;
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

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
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
        onCreate={() => {}}
        onSwitch={() => {}}
      />,
    ),
  );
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
