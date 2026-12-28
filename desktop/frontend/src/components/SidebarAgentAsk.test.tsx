// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  answer: vi.fn<(id: string, shown: AgentDialog, option: { key: string }) => Promise<"sent" | "changed">>(),
  write: vi.fn<(id: string, shown: AgentDialog, option: { key: string }, text: string) => Promise<"sent" | "changed">>(),
  act: vi.fn<(id: string, shown: AgentDialog, action: { kind: string }) => Promise<"sent" | "changed">>(),
  toast: vi.fn(),
}));

vi.mock("../agentDialogScreen", () => ({
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  writeAgentDialog: screen.write,
  actOnAgentDialog: screen.act,
}));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(screen.toast, { error: vi.fn() }) }));

import { SidebarAgentAsk } from "./SidebarAgentAsk";

const BASH: AgentDialog = {
  question: "Do you want to proceed?",
  details: ["Bash command", "make train EPOCHS=3"],
  options: [
    { key: "1", label: "Yes", description: "", selected: true, typed: false },
    { key: "2", label: "Yes, and don't ask again for: make train *", description: "", selected: false, typed: false },
    { key: "3", label: "No", description: "", selected: false, typed: false },
  ],
};

let container: HTMLDivElement;
let root: Root;
let onOpen: ReturnType<typeof vi.fn<() => void>>;

function render(since: number | null = null) {
  act(() =>
    root.render(
      <SidebarAgentAsk
        projectName="web"
        agent={{ key: "claude_code_a", title: "Train", since }}
        terminalId="%7"
        lead="pl-2.5"
        onOpen={onOpen}
      />,
    ),
  );
}

const answers = () => [...container.querySelectorAll('[role="group"] button')] as HTMLButtonElement[];

const buttonByText = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onOpen = vi.fn<() => void>();
  screen.dialog = BASH;
  screen.answer.mockReset();
  screen.answer.mockResolvedValue("sent");
  screen.write.mockReset();
  screen.write.mockResolvedValue("sent");
  screen.act.mockReset();
  screen.act.mockResolvedValue("sent");
  screen.toast.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("SidebarAgentAsk", () => {
  it("says what the agent wants as its chat does, what it is about and the agent's own choices", () => {
    render();
    expect(container.textContent).toContain("Claude wants to run a command");
    expect(container.textContent).not.toContain("Do you want to proceed?");
    expect(container.textContent).toContain("make train EPOCHS=3");
    expect(answers().map((b) => b.textContent)).toEqual([
      "1Yes",
      "2Yes, and don't ask again for: make train *",
      "3No",
    ]);
  });

  it("ticks a pick-many question's boxes and offers its Submit", async () => {
    const many: AgentDialog = {
      question: "Which colors do you like?",
      details: [],
      options: [
        { key: "1", label: "Red", description: "", selected: true, typed: false, checked: false },
        { key: "2", label: "Green", description: "", selected: false, typed: false, checked: true },
      ],
      submit: { key: "\t", label: "Submit", description: "", selected: false, typed: false },
    };
    screen.dialog = many;
    render();
    const buttons = answers();
    expect(buttons.map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["1Red", "false"],
      ["2Green", "true"],
      ["⇥Submit", null],
    ]);
    await act(async () => buttonByText("Submit")!.click());
    expect(screen.answer).toHaveBeenCalledWith("%7", many, many.submit);
  });

  it("takes a second tick before the first one shows", async () => {
    const box = (key: string, label: string) => ({ key, label, description: "", selected: key === "1", typed: false, checked: false });
    const own = { ...box("3", "Type something"), typed: true, input: true, text: "" };
    const submit = { key: "\t", label: "Submit", description: "", selected: false, typed: false };
    screen.dialog = { question: "Which colors?", details: [], options: [box("1", "Red"), box("2", "Green"), own], submit };
    render();
    await act(async () => buttonByText("Red")!.click());
    await act(async () => buttonByText("Green")!.click());
    expect(screen.answer.mock.calls.map(([, , option]) => option.key)).toEqual(["1", "2"]);
    act(() => {
      const field = container.querySelector("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Teal");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => buttonByText("Submit")!.click());
    expect(screen.write).toHaveBeenCalledWith("%7", screen.dialog, own, "Teal");
    expect(screen.answer.mock.calls.at(-1)?.[2].key).toBe("\t");
  });

  it("shows nothing when the screen holds no dialog", () => {
    screen.dialog = null;
    render();
    expect(container.textContent).toBe("");
  });

  it("shows a long command whole, the lines the dialog has more of too", () => {
    const long = "rm -rf public/api .next/cache && npm run build && git push -f origin main";
    screen.dialog = { ...BASH, details: ["Bash command", "Publishes the docs", long], more: ["echo done"] };
    render();
    expect(container.textContent).toContain("Publishes the docs");
    expect(container.querySelector("pre")!.textContent).toBe(`${long}\necho done`);
    expect(container.innerHTML).not.toContain("truncate");
  });

  it("shows what the agent says about a command under it, not as part of it", () => {
    const remark = "This command reads a variable that can't be checked.";
    screen.dialog = { ...BASH, more: [remark], remarks: [remark] };
    render();
    expect(container.querySelector("pre")!.textContent).toBe("make train EPOCHS=3");
    expect(container.textContent).toContain(remark);
  });

  it("names the file an edit changes and shows its lines", async () => {
    screen.dialog = {
      ...BASH,
      question: "Do you want to make this edit to deploy.yml?",
      details: ["Edit file", "ci/deploy.yml", "4 - retries: 1", "4 + retries: 3"],
    };
    render();
    expect(container.textContent).toContain("Claude wants to edit deploy.yml+1−1");
    expect(container.textContent).toContain("ci/");
    vi.useRealTimers();
    await act(async () => void (await import("./conversation/ConversationDiff")));
    await vi.waitFor(() => expect(container.querySelector("[data-code-rows]")?.children).toHaveLength(2));
  });

  it("answers with the picked option's number", async () => {
    render();
    await act(async () => buttonByText("No")!.click());
    expect(screen.answer).toHaveBeenCalledWith("%7", BASH, BASH.options[2]);
    expect(buttonByText("Yes")!.disabled).toBe(true);
  });

  it("warns instead of answering when the question changed under the click", async () => {
    screen.answer.mockResolvedValue("changed");
    render();
    await act(async () => buttonByText("Yes")!.click());
    expect(screen.toast).toHaveBeenCalledWith("The question changed. Check it again before answering.");
    expect(buttonByText("Yes")!.disabled).toBe(false);
  });

  it("points to the terminal when an answer leaves the dialog where it was", async () => {
    render();
    await act(async () => buttonByText("Yes")!.click());
    expect(container.textContent).not.toContain("didn't reach");
    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(container.textContent).toContain("That didn't reach the agent.");
    act(() => buttonByText("Answer in the terminal")!.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("opens the terminal after picking a choice that needs typing", async () => {
    screen.dialog = {
      question: "Which color do you prefer?",
      details: [],
      options: [
        { key: "1", label: "Red", description: "Choose red", selected: true, typed: false },
        { key: "2", label: "Type something.", description: "", selected: false, typed: true },
      ],
    };
    render();
    await act(async () => buttonByText("Something else")!.click());
    expect(screen.answer.mock.calls[0][2].key).toBe("2");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("explains a choice under its name, and leaves a plain yes or no as it was", () => {
    screen.dialog = {
      ...BASH,
      options: [{ ...BASH.options[0], label: "Soft delete", description: "Support can bring them back." }, BASH.options[2]],
    };
    render();
    const [soft, no] = answers();
    expect(soft.querySelector(".line-clamp-2")!.textContent).toBe("Support can bring them back.");
    expect(soft.title).toBe("Soft delete\nSupport can bring them back.");
    expect(no.textContent).toBe("3No");
    expect(no.querySelector(".line-clamp-2")).toBeNull();
  });
});

describe("an answer in one's own words", () => {
  const OWN: AgentDialog = {
    question: "How often should a failed webhook retry?",
    details: [],
    options: [
      { key: "1", label: "Every minute", description: "", selected: true, typed: false },
      { key: "2", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" },
    ],
  };
  const field = () => container.querySelector("input")!;
  const type = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
  const press = (key: string) =>
    act(async () => void field().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

  beforeEach(() => {
    screen.dialog = OWN;
    render();
  });
  afterEach(() => press("Escape"));

  it("is written in a field with the choice's number and sent with Return, without opening the tab", async () => {
    expect(field().closest(".flex.min-w-0")!.parentElement!.textContent).toContain("2");
    await press("Enter");
    expect(screen.write).not.toHaveBeenCalled();
    type("Ten times in one day");
    await press("Enter");
    expect(screen.write).toHaveBeenCalledWith("%7", OWN, OWN.options[1], "Ten times in one day");
    expect(onOpen).not.toHaveBeenCalled();
    await press("Enter");
    expect(screen.write).toHaveBeenCalledTimes(1);
  });

  it("is cleared by Escape, which leaves the question open", async () => {
    type("Ten times");
    await press("Escape");
    expect(field().value).toBe("");
    expect(container.textContent).toContain(OWN.question);
    expect(screen.answer).not.toHaveBeenCalled();
  });

  it("stays written when it didn't reach the agent", async () => {
    type("Ten times");
    await press("Enter");
    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(container.textContent).toContain("That didn't reach the agent.");
    expect(field().value).toBe("Ten times");
  });

  it("shows the words the agent's own box holds, also those added in the chat", () => {
    screen.dialog = { ...OWN, options: [OWN.options[0], { ...OWN.options[1], text: "Ten times" }] };
    render();
    expect(field().value).toBe("Ten times");
    type("Ten times a day");
    screen.dialog = { ...OWN, options: [OWN.options[0], { ...OWN.options[1], text: "Twice" }] };
    render();
    expect(field().value).toBe("Ten times a day");
  });

  it("isn't kept for the next time once another choice was picked", async () => {
    type("Ten times");
    await act(async () => buttonByText("Every minute")!.click());
    act(() => root.unmount());
    root = createRoot(container);
    render();
    expect(field().value).toBe("");
  });

  it("starts empty when the same question comes back at once, however it was answered", async () => {
    render(1);
    type("Ten times");
    await act(async () => buttonByText("Every minute")!.click());
    render(2);
    expect(field().value).toBe("");
    expect(field().readOnly).toBe(false);
    type("Twice");
    await act(async () => press("Enter"));
    expect(field().value).toBe("Twice");
    await act(async () => render(3));
    expect(field().value).toBe("");
    act(() => void vi.advanceTimersByTime(3_000));
    expect(container.textContent).not.toContain("didn't reach the agent");
  });

  it("goes along when the question moves to the dock and back", () => {
    type("Ten ti");
    act(() => root.unmount());
    root = createRoot(container);
    render();
    expect(field().value).toBe("Ten ti");
  });
});

describe("one of several questions", () => {
  const step = (current: number) => ({
    ...BASH,
    question: current === 3 ? "Review your answers" : "Which channels?",
    tabs: ["Layout", "Channels", "Retention", "Submit"].map((label, i) => ({
      label,
      done: false,
      current: i === current,
    })),
  });

  const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

  it("has a tab for each, the one on screen picked", () => {
    screen.dialog = step(1);
    render();
    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([
      ["Layout", "false"],
      ["Channels", "true"],
      ["Retention", "false"],
      ["Submit", "false"],
    ]);
  });

  it("goes to another one, and still takes an answer meanwhile", async () => {
    const shown = step(1);
    screen.dialog = shown;
    render();
    await act(async () => tabs()[2].click());
    expect(screen.act).toHaveBeenCalledWith("%7", shown, { kind: "tab", to: 2 });
    expect(answers().every((button) => !button.disabled)).toBe(true);
    await act(async () => void vi.advanceTimersByTime(2500));
    expect(container.textContent).not.toContain("didn't reach");
  });

  it("says so when the form moved on before the tab was picked", async () => {
    screen.act.mockResolvedValue("changed");
    screen.dialog = step(1);
    render();
    await act(async () => tabs()[0].click());
    expect(screen.toast).toHaveBeenCalledWith("The question changed. Check it again before answering.");
  });
});
