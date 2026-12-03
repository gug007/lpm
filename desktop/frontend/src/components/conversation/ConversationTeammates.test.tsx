// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TeammateItem, TeammateMessage } from "../../conversation/types";
import { ConversationTeammates } from "./ConversationTeammates";
import { type ConversationState } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: async () => false, tokenizeLines: async () => [] }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const REPORT = "The work line no longer draws dots.\n\n- **Part 1**: strings\n- **Part 2**: icons";

function show(...messages: TeammateMessage[]) {
  const item: TeammateItem = { id: "w", kind: "teammate", messages };
  const state: ConversationState = { live: false, revealed: false, stopped: new Map() };
  act(() =>
    root.render(
      <ConversationStateProvider value={state}>
        <ConversationTeammates item={item} />
      </ConversationStateProvider>,
    ),
  );
}

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name);

describe("ConversationTeammates", () => {
  it("shows one message as a card with its sender and how its turn went, folded until opened", () => {
    show({ from: "ios-port", color: "blue", state: "finished", text: REPORT });
    expect(container.querySelector("section")?.getAttribute("aria-label")).toBe("From ios-port");
    expect(container.textContent).toContain("Finished");
    expect(container.querySelector("strong")).toBeNull();
    expect(button("Copy")).toBeTruthy();
    expect(button("Edit and resend")).toBeUndefined();
    act(() => button("Show all")!.click());
    expect(container.querySelector("strong")?.textContent).toBe("Part 1");
    expect(button("Show less")).toBeTruthy();
  });

  it("says why a teammate stopped, in place of a report", () => {
    show({ from: "android-port", color: "green", state: "failed", text: "API Error: ENOTFOUND" });
    expect(container.textContent).toContain("Stopped");
    expect(container.textContent).toContain("API Error: ENOTFOUND");
    expect(button("Show all")).toBeUndefined();
  });

  it("says a teammate went idle on a quiet line", () => {
    show({ from: "website", color: "yellow", state: "idle" });
    expect(container.querySelector("section")).toBeNull();
    expect(container.textContent).toBe("website went idle");
  });

  it("puts several on one card, a line each that opens to the whole message", () => {
    show(
      { from: "ios-port", color: "blue", state: "finished", text: REPORT },
      { from: "website", color: "nope", state: "message", summary: "Demo updated", text: "Rebuilt the demo." },
    );
    expect(container.textContent).toContain("2 teammate messages");
    const rows = [...container.querySelectorAll("button[aria-expanded]")];
    expect(rows.map((row) => row.textContent)).toEqual([
      "ios-portThe work line no longer draws dots. Part 1: strings Part 2: icons",
      "websiteDemo updated",
    ]);
    act(() => (rows[1] as HTMLButtonElement).click());
    expect(container.textContent).toContain("Rebuilt the demo.");
  });
});
