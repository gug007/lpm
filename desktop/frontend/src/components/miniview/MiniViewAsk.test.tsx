// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";

const screen = vi.hoisted(() => ({
  answer: vi.fn<(id: string, shown: AgentDialog, option: { key: string }) => Promise<"sent" | "changed">>(),
}));
vi.mock("../../agentDialogScreen", () => ({ answerAgentDialog: screen.answer, writeAgentDialog: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

import { MiniViewAsk } from "./MiniViewAsk";

const option = (key: string, label: string, description = "", typed = false) => ({
  key,
  label,
  description,
  selected: key === "1",
  typed,
});
const FORMAT: AgentDialog = {
  question: "Which format should the invoice export use?",
  details: [],
  options: [
    option("1", "CSV", "Opens in any spreadsheet."),
    option("2", "PDF", "Ready to send to customers."),
    option("3", "XLSX"),
    option("4", "Type something.", "", true),
    option("5", "Chat about this", "", true),
  ],
};

let host: HTMLDivElement;
let root: Root;
const onOpen = vi.fn<() => void>();
const onView = vi.fn<() => void>();

const render = (dialog: AgentDialog) =>
  act(() =>
    root.render(
      <div onClick={onView}>
        <MiniViewAsk terminalId="t1" dialog={dialog} height={96} onOpen={onOpen} />
      </div>,
    ),
  );
const buttons = () => [...host.querySelectorAll("button")];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  screen.answer.mockReset();
  screen.answer.mockResolvedValue("sent");
  onOpen.mockReset();
  onView.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("shows the question and every choice with what it means", () => {
  render(FORMAT);
  expect(host.textContent).toContain(FORMAT.question);
  expect(buttons().map((b) => b.textContent)).toEqual([
    "1CSVOpens in any spreadsheet.",
    "2PDFReady to send to customers.",
    "3XLSX",
    "4Type something.",
    "5Chat about this",
  ]);
});

it("shows the command a permission prompt is about", () => {
  render({
    question: "Do you want to proceed?",
    details: ["Bash command", "Removes the old build", "rm -rf dist"],
    options: [option("1", "Yes"), option("2", "No")],
  });
  expect(host.textContent).toContain("rm -rf dist");
});

it("answers in place, and opens the tab only for a choice that needs typing", async () => {
  render(FORMAT);
  await act(async () => buttons()[1].click());
  expect(screen.answer).toHaveBeenCalledWith("t1", FORMAT, FORMAT.options[1]);
  expect(onOpen).not.toHaveBeenCalled();
  expect(onView).not.toHaveBeenCalled();
  act(() => root.unmount());
  root = createRoot(host);
  render(FORMAT);
  await act(async () => buttons()[3].click());
  expect(onOpen).toHaveBeenCalledTimes(1);
});
