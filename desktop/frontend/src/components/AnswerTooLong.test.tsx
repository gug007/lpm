// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { askDraft, askDraftKey, keepAskDraft } from "../askDrafts";
import { ConversationAskInput } from "./conversation/ConversationAskInput";
import { ConversationAskMcpForm } from "./conversation/ConversationAskMcpForm";
import { ConversationAskNote } from "./conversation/ConversationAskNote";
import { SidebarAskOwnAnswer } from "./SidebarAskOwnAnswer";

const toast = vi.hoisted(() => ({ error: vi.fn() }));
const write = vi.hoisted(() => vi.fn(async () => "sent"));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../agentDialogScreen", () => ({ writeAgentDialog: write }));

const TOO_LONG = "That answer is too long. Keep it under 10,000 characters.";
const LONG = `${"x".repeat(10_000)}y`;
const LONG_FIELD = `${"x".repeat(1000)}y`;
const box: AgentDialogOption = { key: "3", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

const field = () => container.querySelector("input")!;

/** Writes `text` in the field of `ui` and presses ↵. */
function answer(ui: ReactNode, text: string) {
  act(() => root.render(ui));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
  act(() => void field().dispatchEvent(new Event("input", { bubbles: true })));
  act(() => void field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
}

it("is said on every card that takes an answer, which sends nothing and keeps the words", () => {
  const send = vi.fn();
  answer(<ConversationAskInput agent="Claude" option={box} onSend={send} onClose={() => {}} />, LONG);
  expect(container.textContent).toContain(TOO_LONG);
  expect(field().value).toBe(LONG);
  answer(<SidebarAskOwnAnswer draftKey="card" option={box} disabled={false} onSend={send} />, LONG);
  expect(container.textContent).toContain(TOO_LONG);
  expect(askDraft("card")).toBe(LONG);
  answer(<ConversationAskNote note="" editing onEdit={() => {}} onSave={send} onClose={() => {}} />, LONG_FIELD);
  expect(container.textContent).toContain("That note is too long. Keep it under 1,000 characters.");
  expect(send).not.toHaveBeenCalled();
});

it("is sent up to the limit, however many bytes its characters take", () => {
  const send = vi.fn();
  answer(<ConversationAskInput agent="Claude" option={box} onSend={send} onClose={() => {}} />, "🎈".repeat(10_000));
  expect(send).toHaveBeenCalledWith("🎈".repeat(10_000), false);
});

it("keeps a server's form from going without the words, but not from being turned down", () => {
  const act_ = vi.fn();
  const form = { server: "releases", message: "Who?", above: 0, below: 0, fields: [{ label: "Name", required: true, value: "", current: true, kind: "text" as const }] };
  answer(<ConversationAskMcpForm form={form} onAct={act_} />, LONG_FIELD);
  expect(container.textContent).toContain("That answer is too long. Keep it under 1,000 characters.");
  const press = (label: string) => act(() => [...container.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
  press("Set");
  press("Accept");
  expect(act_).not.toHaveBeenCalled();
  press("Decline");
  expect(act_.mock.calls).toEqual([[{ kind: "decline" }]]);
});

it("holds up Submit while an own choice typed but not added is too long", async () => {
  const { addDraftedChoice } = await import("../conversation/draftedChoice");
  const dialog = { question: "Which pages?", details: [], options: [{ ...box, checked: false }] } as AgentDialog;
  const submit = { ...box, key: "\t", label: "Submit", input: undefined };
  const key = askDraftKey("t", dialog, dialog.options[0]);
  keepAskDraft(key, LONG);
  expect(await addDraftedChoice("t", dialog, submit)).toBe("long");
  expect(toast.error).toHaveBeenCalledWith(TOO_LONG);
  expect(write).not.toHaveBeenCalled();
  expect(askDraft(key)).toBe(LONG);
});
