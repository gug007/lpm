// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));

import { useTalkStore } from "../../store/talk";
import { fullTalkPlan } from "../../talk/plan";
import { TalkFailure } from "./TalkFailure";

vi.mock("../../hooks/useVoiceDictation", () => ({ DICTATION_AVAILABLE: true }));

let host: HTMLDivElement;
let root: Root;
const talk = () => useTalkStore.getState();
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)?.click());
const plan = fullTalkPlan({ project: "auth-service", prompt: "fix it" });

async function fail(state: Partial<ReturnType<typeof talk>>) {
  await act(async () => {
    useTalkStore.setState({
      phase: "failed",
      failure: { title: "Couldn't make the plan", message: "Say the task too." },
      base: null,
      changes: [],
      ...state,
    });
    root.render(<TalkFailure />);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useTalkStore.setState({ phase: "closed", failure: null, base: null, text: "", changes: [] });
});

describe("a plan that couldn't be made", () => {
  it("shows the sentence it was made from, to edit", async () => {
    await fail({ text: "In auth service have Claude" });
    expect(host.textContent).toContain("“In auth service have Claude”");
    expect(button("Try again")).toBeUndefined();
    await press("Edit");
    expect(talk()).toMatchObject({ phase: "ask", text: "In auth service have Claude" });
  });

  it("listens again with an empty field", async () => {
    await fail({ text: "In auth service have Claude" });
    await press("Say again");
    expect(talk()).toMatchObject({ phase: "ask", text: "" });
  });

  it("shows a failed change as the change and keeps the plan", async () => {
    const base = { text: "fix the login", plan, candidates: [], projects: [], tabs: [] };
    await fail({ text: "use kodeks", base, changes: ["in a worktree"] });
    expect(host.textContent).toContain("Change: “use kodeks”");
    expect(host.textContent).not.toContain("in a worktree");
    await press("Say again");
    expect(talk()).toMatchObject({ phase: "ask", text: "", base });

    await fail({ text: "use kodeks", base });
    await press("Edit");
    expect(talk()).toMatchObject({ phase: "ask", text: "use kodeks", base });

    await fail({ text: "use kodeks", base });
    await press("Back to the plan");
    expect(talk()).toMatchObject({ phase: "plan", text: "fix the login", plan });
  });
});
