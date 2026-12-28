import { describe, expect, it } from "vitest";
import type { AgentDialog } from "../agentDialog";
import { askKey } from "./askKeys";

const plain = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
const press = (key: string, dialog: AgentDialog, mods = {}) => askKey({ ...plain, ...mods, key }, dialog);

const prompt: AgentDialog = {
  question: "Do you want to proceed?",
  details: [],
  options: [
    { key: "1", label: "Yes", description: "", selected: true, typed: false },
    { key: "2", label: "No", description: "", selected: false, typed: false },
  ],
};
const form: AgentDialog = {
  ...prompt,
  tabs: [
    { label: "Layout", done: false, current: true },
    { label: "Submit", done: true, current: false },
  ],
  note: "",
};

describe("askKey", () => {
  it("answers with a number or Enter, as the terminal does", () => {
    expect(press("2", prompt)).toEqual({ pick: prompt.options[1] });
    expect(press("Enter", prompt)).toEqual({ pick: prompt.options[0] });
    expect(press("7", prompt)).toBeNull();
  });

  it("ticks the highlighted box of a pick-many question with Space", () => {
    const box = (key: string, selected: boolean) => ({ ...prompt.options[0], key, selected, checked: false });
    const submit = { ...prompt.options[0], key: "submit", label: "Submit", selected: false };
    const many: AgentDialog = { ...prompt, options: [box("1", false), box("2", true)], submit };
    expect(press(" ", many)).toEqual({ pick: many.options[1] });
    expect(press(" ", { ...many, options: [box("1", false)], submit: { ...submit, selected: true } })).toBeNull();
    expect(press(" ", prompt)).toBeNull();
  });

  it("moves between a form's questions, and only a form's", () => {
    expect(press("Tab", form)).toEqual({ form: { kind: "step", by: 1 } });
    expect(press("Tab", form, { shiftKey: true })).toEqual({ form: { kind: "step", by: -1 } });
    expect(press("ArrowRight", form)).toEqual({ form: { kind: "step", by: 1 } });
    expect(press("ArrowLeft", form)).toEqual({ form: { kind: "step", by: -1 } });
    expect(press("Tab", prompt)).toBeNull();
    expect(press("ArrowLeft", prompt)).toBeNull();
  });

  it("moves the highlight, notes where a note goes, and cancels", () => {
    expect(press("ArrowUp", prompt)).toEqual({ form: { kind: "move", by: -1 } });
    expect(press("n", form)).toEqual({ note: true });
    expect(press("n", prompt)).toBeNull();
    expect(press("Escape", prompt)).toEqual({ form: { kind: "cancel" } });
  });

  it("answers a question beside the message box by its number alone", () => {
    const option = (key: string, press: string) => ({ key, label: key, description: "", selected: false, typed: false, press });
    const sandbox = { question: "Allow example.org?", details: [], options: [option("1", "\x18o"), option("2", "\x18d")] };
    const press = (key: string) => askKey({ key, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false }, sandbox);
    expect(press("2")).toEqual({ pick: sandbox.options[1] });
    for (const key of ["Escape", "ArrowDown", "ArrowUp", "Tab", "Enter", " "]) expect(press(key)).toBeNull();
  });

  it("leaves chords to the app", () => {
    expect(press("1", prompt, { metaKey: true })).toBeNull();
    expect(press("Tab", form, { ctrlKey: true })).toBeNull();
  });
});
