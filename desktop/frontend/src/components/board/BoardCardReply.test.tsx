// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  open: true,
  answer: vi.fn<(id: string, shown: AgentDialog, option: { key: string }) => Promise<"sent" | "changed">>(),
}));
vi.mock("../../agentDialogScreen", () => ({ useAgentDialog: () => screen.dialog, answerAgentDialog: screen.answer, writeAgentDialog: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("../InteractivePane", () => ({ hasInteractivePaneSession: () => screen.open }));
vi.mock("../miniview/MiniViewReply", () => ({ MiniViewReply: () => <input aria-label="Reply" /> }));

import { BoardCardReply } from "./BoardCardReply";

const option = (key: string, label: string, more: Partial<AgentDialogOption> = {}): AgentDialogOption => ({
  key,
  label,
  description: "",
  selected: key === "1",
  typed: false,
  ...more,
});

const QUEUE: AgentDialog = {
  question: "Which queue should the worker use?",
  details: ["services/worker/queue.ts"],
  options: [
    option("1", "BullMQ"),
    option("2", "SQS"),
    option("3", "Inngest"),
    option("4", "Postgres"),
    option("5", "Type something.", { typed: true }),
  ],
};

let host: HTMLDivElement;
let root: Root;
const onOpen = vi.fn<() => void>();
const onCard = vi.fn<() => void>();

function render(dialog: AgentDialog | null) {
  screen.dialog = dialog;
  act(() =>
    root.render(
      <div onClick={onCard}>
        <BoardCardReply since={null} terminalId="t1" agentName="Claude" onOpen={onOpen} />
      </div>,
    ),
  );
}
const buttons = () => [...host.querySelectorAll("button")];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  screen.open = true;
  screen.answer.mockReset().mockResolvedValue("sent");
  onOpen.mockReset();
  onCard.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("a waiting card", () => {
  it("shows the question, what it's about and every choice", () => {
    render(QUEUE);
    expect(host.textContent).toContain("Which queue should the worker use?");
    expect(host.textContent).toContain("services/worker/queue.ts");
    expect(buttons().map((b) => b.textContent)).toEqual([
      "1BullMQ",
      "2SQS",
      "3Inngest",
      "4Postgres",
      "5Type something.",
    ]);
  });

  it("answers without opening the card", async () => {
    render(QUEUE);
    await act(async () => buttons()[3].click());
    expect(screen.answer).toHaveBeenCalledWith("t1", QUEUE, QUEUE.options[3]);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onCard).not.toHaveBeenCalled();
  });

  it("opens the chat for a choice that needs typing", async () => {
    render(QUEUE);
    await act(async () => buttons()[4].click());
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("offers a pick-many question's Submit", () => {
    render({
      question: "Which checks?",
      details: [],
      options: [option("1", "Lint", { checked: true }), option("2", "Types", { checked: false })],
      submit: option("\t", "Submit", { selected: false }),
    });
    expect(buttons().map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["1Lint", "true"],
      ["2Types", "false"],
      ["⇥Submit", null],
    ]);
  });

  it("sends an MCP server's form to the chat instead of offering a reply", () => {
    render({
      question: "Deploy settings",
      details: [],
      options: [],
      mcpForm: { server: "deploy", message: "", fields: [], above: 0, below: 0 },
    });
    expect(host.querySelector("input")).toBeNull();
    act(() => buttons()[0].click());
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("offers Reply for a tab this window hasn't opened, and opens its chat", () => {
    screen.open = false;
    render(null);
    const reply = buttons().find((b) => b.textContent === "Reply")!;
    act(() => reply.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onCard).not.toHaveBeenCalled();
  });

  it("takes a reply when nothing is asked on screen", () => {
    render(null);
    expect(host.querySelector("input")).not.toBeNull();
  });

  it("says which of several questions it is", () => {
    const tabs = ["Queue", "Retries", "Submit"].map((label, i) => ({ label, done: false, current: i === 0 }));
    render({ ...QUEUE, tabs });
    expect(host.textContent).toContain("Question 1 of 2Queue");
  });
});
