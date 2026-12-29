// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSE_DELAY_MS } from "../../hooks/useHoverPopup";
import { PANE_HEADER } from "../../hooks/useWideHeader";
import { useSettingsStore, type AgentTabView } from "../../store/settings";
import { ConversationViewToggle, LABELS_MIN_PX, VIEWS_OPEN_DELAY_MS } from "./ConversationViewToggle";

let host: HTMLDivElement;
let root: Root;
const was = useSettingsStore.getState().update;

const side = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const views = () => document.querySelector<HTMLElement>('[aria-label="Chat view"]');
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const slide = (from: Element, to: Element) =>
  act(async () => {
    from.dispatchEvent(new MouseEvent("pointerout", { bubbles: true, relatedTarget: to }));
    to.dispatchEvent(new MouseEvent("pointerover", { bubbles: true, relatedTarget: from }));
  });
const move = async (from: Element, to: Element) => {
  await act(async () => from.dispatchEvent(new MouseEvent("pointermove", { bubbles: true })));
  await slide(from, to);
};
const rest = async () => {
  await move(document.body, side("Chat"));
  await wait(VIEWS_OPEN_DELAY_MS);
};
const option = (label: string) =>
  [...views()!.querySelectorAll("button")].find((b) => b.firstChild?.textContent === label)!;
const press = (el: Element, key: string) =>
  act(async () => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

const mount = (agentTabView: AgentTabView) =>
  act(async () => {
    useSettingsStore.setState({
      agentTabView,
      chatView: undefined,
      update: async (patch) => useSettingsStore.setState(patch),
    });
    root.render(<ConversationViewToggle />);
  });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useSettingsStore.setState({ update: was, agentTabView: undefined, chatView: undefined });
  vi.useRealTimers();
});

describe("the chat's views, on the Chat button", () => {
  it("come up once the pointer has rested on it, and go a beat after it leaves", async () => {
    await mount("conversation");
    expect(views()).toBeNull();
    await move(document.body, side("Chat"));
    await wait(VIEWS_OPEN_DELAY_MS - 1);
    expect(views()).toBeNull();
    await wait(1);
    expect(views()).not.toBeNull();
    await move(side("Chat"), document.body);
    await wait(CLOSE_DELAY_MS);
    expect(views()).toBeNull();
  });

  it("show the chat in the one clicked, straight from the terminal", async () => {
    await mount("terminal");
    await rest();
    const focus = option("Focus");
    await move(side("Chat"), focus);
    await wait(CLOSE_DELAY_MS * 2);
    await act(async () => focus.click());
    expect(useSettingsStore.getState()).toMatchObject({ chatView: "focus", agentTabView: "conversation" });
    expect(focus.getAttribute("aria-pressed")).toBe("true");
    await move(focus, document.body);
    await wait(CLOSE_DELAY_MS);
    expect(views()).toBeNull();
  });

  it("come up over the click that shows the chat, unless the pointer leaves right after", async () => {
    await mount("terminal");
    await move(document.body, side("Chat"));
    await act(async () => side("Chat").click());
    await wait(VIEWS_OPEN_DELAY_MS);
    expect(views()).not.toBeNull();
    await move(side("Chat"), document.body);
    await wait(CLOSE_DELAY_MS);
    await move(document.body, side("Chat"));
    await act(async () => side("Chat").click());
    await move(side("Chat"), document.body);
    await wait(VIEWS_OPEN_DELAY_MS * 2);
    expect(views()).toBeNull();
  });

  it("go when the terminal is shown instead", async () => {
    await mount("conversation");
    await rest();
    await act(async () => side("Terminal").click());
    expect(views()).toBeNull();
  });

  it("stay away when Chat slides under the pointer that clicked Terminal", async () => {
    await mount("conversation");
    await move(document.body, side("Terminal"));
    await act(async () => side("Terminal").click());
    await slide(side("Terminal"), side("Chat"));
    await wait(VIEWS_OPEN_DELAY_MS * 2);
    expect(views()).toBeNull();
    await move(side("Chat"), document.body);
    await rest();
    expect(views()).not.toBeNull();
  });

  it("open on ↓ with the one picked focused, and Escape goes back to the button", async () => {
    await mount("conversation");
    side("Chat").focus();
    await press(side("Chat"), "ArrowDown");
    expect(document.activeElement?.firstChild?.textContent).toBe("Normal");
    await press(document.activeElement!, "Escape");
    expect(views()).toBeNull();
    expect(document.activeElement).toBe(side("Chat"));
  });
});

describe("the words on the two sides", () => {
  const words = () => [side("Terminal").textContent, side("Chat").textContent];

  beforeEach(() => {
    host.setAttribute(PANE_HEADER, "");
  });

  it("show only on the one not selected", async () => {
    vi.spyOn(host, "clientWidth", "get").mockReturnValue(LABELS_MIN_PX);
    await mount("conversation");
    expect(words()).toEqual(["Terminal", ""]);
    await act(async () => side("Terminal").click());
    expect(words()).toEqual(["", "Chat"]);
  });

  it("show on neither in a narrow header", async () => {
    vi.spyOn(host, "clientWidth", "get").mockReturnValue(LABELS_MIN_PX - 1);
    await mount("conversation");
    expect(words()).toEqual(["", ""]);
  });
});
