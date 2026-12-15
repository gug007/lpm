// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  generate: vi.fn(),
  remove: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => ({
  ReadConfig: mocks.read,
  SaveConfig: mocks.save,
  GenerateProjectConfig: mocks.generate,
}));
vi.mock("../../hooks/useAIPicker", () => ({ checkAICLIs: mocks.check }));
vi.mock("../../serviceConfig", () => ({ deleteService: mocks.remove }));
vi.mock("../../notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("../AIGenerateModal", () => ({
  AIGenerateModal: ({
    current,
    startWith,
    onApply,
  }: {
    current: string;
    startWith?: string;
    onApply: (yaml: string, save: boolean) => void;
  }) => (
    <div data-current={current} data-agent={startWith}>
      <button onClick={() => onApply("name: notes\n", true)}>Apply &amp; Save</button>
      <button onClick={() => onApply("name: notes\n", false)}>Apply</button>
    </div>
  ),
}));

import { NoServicesBar } from "./NoServicesBar";

const NONE = { claude: false, codex: false, gemini: false, opencode: false };

let container: HTMLDivElement;
let root: Root;
const props = { onAddService: vi.fn(), onEditDraft: vi.fn(), onChanged: vi.fn() };

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of [...Object.values(mocks), ...Object.values(props)]) mock.mockReset();
});

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

async function show() {
  await act(async () => root.render(<NoServicesBar projectName="notes" placeholder="dev" {...props} />));
}

describe("NoServicesBar", () => {
  it("says nothing was found and offers to draft with the first agent that's installed", async () => {
    mocks.check.mockResolvedValue({ ...NONE, codex: true, gemini: true });
    await show();
    expect(mocks.check).toHaveBeenCalledWith("notes");
    expect(container.textContent).toContain("No services found.");
    expect(button("Draft with Codex")).toBeTruthy();
    expect(button("Add a service")).toBeTruthy();
    expect(button("Just terminals")).toBeTruthy();
  });

  it("leaves drafting out when no agent is installed", async () => {
    mocks.check.mockResolvedValue(NONE);
    await show();
    expect(container.textContent).toContain("No services found.");
    expect([...container.querySelectorAll("button")].some((b) => b.textContent?.startsWith("Draft"))).toBe(false);
  });

  it("saves a drafted config and reports the project's name", async () => {
    mocks.check.mockResolvedValue({ ...NONE, claude: true });
    mocks.read.mockResolvedValue("name: notes\nservices:\n  dev: echo 'configure me'\n");
    mocks.save.mockResolvedValue("notes");
    await show();
    await act(async () => button("Draft with Claude")!.click());
    expect(container.querySelector("[data-current]")!.getAttribute("data-current")).toContain("configure me");
    expect(container.querySelector("[data-agent]")!.getAttribute("data-agent")).toBe("claude");
    await act(async () => button("Apply & Save")!.click());
    expect(mocks.save).toHaveBeenCalledWith("notes", "name: notes\n");
    expect(props.onChanged).toHaveBeenCalledWith("notes");
    expect(container.querySelector("[data-current]")).toBeNull();
  });

  it("hands an unsaved draft to the config editor", async () => {
    mocks.check.mockResolvedValue({ ...NONE, claude: true });
    mocks.read.mockResolvedValue("");
    await show();
    await act(async () => button("Draft with Claude")!.click());
    await act(async () => button("Apply")!.click());
    expect(props.onEditDraft).toHaveBeenCalledWith("name: notes\n");
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("removes the placeholder for a terminals-only project, and adds a service when asked", async () => {
    mocks.check.mockResolvedValue(NONE);
    mocks.remove.mockResolvedValue(undefined);
    await show();
    await act(async () => button("Just terminals")!.click());
    expect(mocks.remove).toHaveBeenCalledWith("notes", "dev");
    expect(props.onChanged).toHaveBeenCalled();
    act(() => button("Add a service")!.click());
    expect(props.onAddService).toHaveBeenCalled();
  });
});
