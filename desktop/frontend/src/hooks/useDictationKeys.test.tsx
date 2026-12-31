// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  VoiceToTextStart: vi.fn(),
  VoiceToTextStop: vi.fn(),
  VoiceToTextCancel: vi.fn(),
  VoiceToTextToggle: vi.fn(),
  SetClipboardText: vi.fn(),
}));

vi.mock("../../bridge/commands", () => commands);
vi.mock("../../bridge/runtime", () => ({ EventsOnReady: async () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useDictationKeys } from "./useDictationKeys";
import { useDictationStore } from "../store/dictation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Keys() {
  useDictationKeys(useDictationStore((s) => s.phase));
  return null;
}

let root: Root;
let composerKeys: string[];
const composer = document.createElement("div");
composer.addEventListener("keydown", (e) => composerKeys.push(e.key));

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  act(() => {
    composer.dispatchEvent(event);
  });
  return event;
}

beforeEach(() => {
  for (const fn of Object.values(commands)) fn.mockReset().mockResolvedValue(undefined);
  composerKeys = [];
  document.body.append(composer);
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Keys />));
});

afterEach(() => {
  act(() => root.unmount());
  useDictationStore.setState({ phase: "idle", error: null, target: null, sendAfter: false });
});

describe("useDictationKeys", () => {
  it("Return finishes a recording instead of reaching the composer", () => {
    act(() => useDictationStore.setState({ phase: "recording" }));
    const event = press("Enter");
    expect(event.defaultPrevented).toBe(true);
    expect(commands.VoiceToTextStop).toHaveBeenCalledOnce();
    expect(composerKeys).toEqual([]);
  });

  it("Esc cancels", () => {
    act(() => useDictationStore.setState({ phase: "recording" }));
    press("Escape");
    expect(commands.VoiceToTextCancel).toHaveBeenCalledOnce();
    expect(useDictationStore.getState().phase).toBe("idle");
    expect(composerKeys).toEqual([]);
  });

  it("asks before throwing away a long take, and discards it on the second Esc", () => {
    act(() => useDictationStore.setState({ phase: "recording", startedAt: Date.now() - 84_000 }));
    press("Escape");
    expect(commands.VoiceToTextCancel).not.toHaveBeenCalled();
    expect(useDictationStore.getState().discardAsked).toBeGreaterThanOrEqual(84_000);
    expect(useDictationStore.getState().phase).toBe("recording");
    act(() => useDictationStore.getState().keep());
    press("Escape");
    expect(commands.VoiceToTextCancel).not.toHaveBeenCalled();
    press("Escape");
    expect(commands.VoiceToTextCancel).toHaveBeenCalledOnce();
    expect(useDictationStore.getState()).toMatchObject({ phase: "idle", discardAsked: null });
  });

  it("Return still finishes a long take while it asks", () => {
    act(() => useDictationStore.setState({ phase: "recording", startedAt: Date.now() - 84_000 }));
    press("Escape");
    press("Enter");
    expect(commands.VoiceToTextStop).toHaveBeenCalledOnce();
  });

  it("⌘↵ also sends, in a field whose recorder can", () => {
    const recordHere = () => useDictationStore.setState({ phase: "recording", target: { element: composer, caret: null } });
    act(recordHere);
    press("Enter", { metaKey: true });
    expect(useDictationStore.getState()).toMatchObject({ phase: "transcribing", sendAfter: false });

    composer.setAttribute("data-dictation-scope", "");
    composer.innerHTML = '<div data-dictation-host="sends"></div>';
    vi.spyOn(composer, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    press("Enter", { metaKey: true });
    expect(useDictationStore.getState()).toMatchObject({ phase: "transcribing", sendAfter: true });
    act(recordHere);
    press("Enter", { metaKey: true });
    expect(commands.VoiceToTextStop).toHaveBeenCalledTimes(2);
    composer.innerHTML = "";
    composer.removeAttribute("data-dictation-scope");
  });

  it("leaves Esc elsewhere alone under a notice that stays up", () => {
    const target = { element: document.createElement("div"), caret: null };
    act(() => useDictationStore.setState({ phase: "error", error: { code: "microphone_denied", message: "No." }, target }));
    press("Escape");
    expect(composerKeys).toEqual(["Escape"]);
    act(() => useDictationStore.setState({ target: { element: composer, caret: null } }));
    press("Escape");
    expect(useDictationStore.getState().phase).toBe("idle");
  });

  it("swallows Return while transcribing so a half-done prompt isn't sent", () => {
    act(() => useDictationStore.setState({ phase: "transcribing" }));
    press("Enter");
    expect(commands.VoiceToTextStop).not.toHaveBeenCalled();
    expect(composerKeys).toEqual([]);
  });

  it("lets Return through under an error notice, and Esc dismisses it", () => {
    act(() => useDictationStore.setState({ phase: "error", error: { code: "no_speech", message: "No speech." } }));
    press("Enter");
    expect(composerKeys).toEqual(["Enter"]);
    press("Escape");
    expect(useDictationStore.getState().phase).toBe("idle");
  });

  it("leaves every key alone when not dictating", () => {
    press("Enter");
    press("Escape");
    expect(composerKeys).toEqual(["Enter", "Escape"]);
  });
});
