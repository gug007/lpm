// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { check, start } = vi.hoisted(() => ({ check: vi.fn(), start: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useAIPicker", () => ({
  checkAICLIs: check,
  aiAvailability: (a: Record<string, boolean>) => a,
}));
vi.mock("../../ciFix", async (original) => ({ ...(await original<object>()), startOption: start }));

import { useAppStore } from "../../store/app";
import type { ActionInfo, MemorySession, ProjectInfo } from "../../types";
import { ContinueSessionButton } from "./ContinueSessionButton";

const session: MemorySession = {
  name: "billing-flow",
  title: "Billing flow",
  path: "/home/.lpm/memory/web/billing-flow.md",
  updatedAt: 0,
  size: 0,
  content: "",
};
const NONE = { claude: false, codex: false, gemini: false, opencode: false };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useAppStore.setState({ projects: [] });
  vi.clearAllMocks();
});

async function show(installed: Record<string, boolean>, project = "web", actions: ActionInfo[] = []) {
  check.mockResolvedValue(installed);
  useAppStore.setState({ projects: [{ name: project, actions } as unknown as ProjectInfo] });
  await act(async () => root.render(<ContinueSessionButton projectName={project} session={session} />));
}

const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(label),
  );

it("names the agent it starts, and starts it on the session", async () => {
  await show({ ...NONE, claude: true, codex: true });
  act(() => button("Continue in Claude")!.click());
  expect(start).toHaveBeenCalledTimes(1);
  const [project, option, prompt] = start.mock.calls[0];
  expect([project, option.agent]).toEqual(["web", "claude"]);
  expect(prompt).toContain("/lpm-memory billing-flow");
  expect(prompt).toContain(session.path);
});

it("offers the other installed agents behind the arrow, and leads with the one picked", async () => {
  await show({ ...NONE, claude: true, codex: true });
  const arrow = button("Continue in another agent")!;
  expect(arrow.getAttribute("aria-expanded")).toBe("false");
  act(() => arrow.click());
  expect(arrow.getAttribute("aria-expanded")).toBe("true");
  expect(document.body.textContent).not.toContain("Continue in Gemini");
  const codex = [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Continue in Codex"))!;
  act(() => codex.click());
  expect(start.mock.calls[0][1].agent).toBe("codex");
  expect(button("Continue in Codex")).toBeDefined();
  expect(arrow.getAttribute("aria-expanded")).toBe("false");
});

it("has no arrow when there is one agent", async () => {
  await show({ ...NONE, codex: true });
  expect(button("Continue in Codex")).toBeDefined();
  expect(button("Continue in another agent")).toBeUndefined();
});

it("is off, and says why, when the computer has no agent", async () => {
  await show(NONE);
  const off = button("Continue. Install ")!;
  expect(off.disabled).toBe(true);
  expect(off.parentElement!.title).toMatch(/^Install .* to continue this session$/);
});

it("asks the connected computer which agents it has", async () => {
  await show({ ...NONE, codex: true }, "peer-0123abcd-web");
  expect(check).toHaveBeenCalledWith("peer-0123abcd-web");
  act(() => button("Continue in Codex")!.click());
  expect(start.mock.calls[0][0]).toBe("peer-0123abcd-web");
});
