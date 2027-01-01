// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { ToolItem } from "../../conversation/types";
import { useAskedStep } from "../../store/askedStep";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, answer: vi.fn(async () => "sent" as const) }));
vi.mock("../../agentDialogScreen", () => ({ useAgentDialog: () => screen.dialog, answerAgentDialog: screen.answer }));
vi.mock("../../../bridge/commands", () => ({
  AgentConversationDetail: async () => ({ ok: true, item: "c", parts: [{ label: "", style: "code", text: "rm -rf dist && npm run build" }] }),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

let host: HTMLDivElement;
let root: Root;
const scope = { projectName: "app", session: { provider: "claude", sessionId: "s" } } as ConversationScope;
const step: ToolItem = { id: "c", kind: "tool", what: "run", verb: "Running", subject: "rm -rf dist && npm run build", command: "rm -rf dist && npm run build", state: "running" };
const command = (...details: string[]): AgentDialog => ({
  question: "Do you want to proceed?",
  details: ["Bash command", ...details, "rm -rf dist && npm run build"],
  options: [
    { key: "1", label: "Yes", description: "", selected: true, typed: false },
    { key: "2", label: "No", description: "", selected: false, typed: false },
  ],
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  useAskedStep.setState({ asked: {}, answeredAt: {} });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function show(dialog: AgentDialog | null) {
  screen.dialog = dialog;
  await act(async () =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} steps={[step]} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const lines = () => [...host.querySelectorAll("section > p, section > div > p")].map((p) => p.textContent);

it("says what a command is for under the title, only when Claude does", async () => {
  await show(command("Clear the cache and build the site"));
  expect(lines()).toEqual(["Claude wants to run a command", "Clear the cache and build the site"]);
  expect(host.textContent).not.toContain("Bash command");
  await show(command());
  expect(lines()).toEqual(["Claude wants to run a command"]);
});

it("says which of the prompts waiting it is", async () => {
  await show({ ...command(), place: "1 of 3" });
  expect(host.textContent).toContain("Claude wants to run a command1 of 3");
  await show({ ...command(), place: "2 of 3" });
  expect(host.textContent).toContain("Claude wants to run a command2 of 3");
  await show(command());
  expect(host.textContent).not.toMatch(/\d of \d/);
});

it("tells the step's row it waits, until it's answered", async () => {
  await show(command());
  expect(useAskedStep.getState().asked).toEqual({ t: "c" });
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Yes"))!.click());
  expect(screen.answer).toHaveBeenCalled();
  expect(useAskedStep.getState().asked).toEqual({});
  expect(useAskedStep.getState().answeredAt.c).toBeGreaterThan(0);
});

it("names the file an edit is to, with the folder it's in and the way to it", async () => {
  const openFile = vi.fn();
  screen.dialog = {
    ...command(),
    question: "Do you want to make this edit to deploy.yml?",
    details: ["Edit file", "ci/deploy.yml", "4 - retries: 1", "4 + retries: 3"],
  };
  await act(async () =>
    root.render(
      <ConversationScopeContext.Provider value={{ ...scope, openFile, relative: (path) => path }}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
  expect(lines()).toEqual(["Claude wants to edit deploy.yml+1−1"]);
  expect(host.textContent).toContain("ci/Open file");
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Open file")!.click());
  expect(openFile).toHaveBeenCalledWith("ci/deploy.yml", 4);
});

it("fills the answer ↵ would pick", async () => {
  await show(command());
  const [yes, no] = [...host.querySelectorAll('[aria-keyshortcuts]')];
  expect(yes.className).toContain("bg-[var(--accent-amber-fill)]");
  expect(no.className).not.toContain("bg-[var(--accent-amber-fill)]");
});

it("says over the answers what the command can't undo, and tints that part", async () => {
  await show(command("Clear the cache and build the site"));
  const section = host.querySelector("section")!;
  expect([...section.children].map((el) => el.textContent)).toContain("Deletes files");
  expect(host.querySelector("pre span")?.textContent).toBe("rm");
});
