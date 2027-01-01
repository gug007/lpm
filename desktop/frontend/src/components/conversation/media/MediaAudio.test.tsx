// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../mediaPreview", async (original) => ({
  ...(await original<typeof import("../../mediaPreview")>()),
  useMediaPreview: (path: string) => ({ src: `lpm-media://${path}`, error: null }),
}));

const made: FakeAudio[] = [];
class FakeAudio {
  paused = true;
  currentTime = 0;
  duration = 38;
  onplay?: () => void;
  onpause?: () => void;
  onloadedmetadata?: () => void;
  ontimeupdate?: () => void;
  onended?: () => void;
  onerror?: () => void;
  constructor(readonly src: string) {
    made.push(this);
  }
  play() {
    this.paused = false;
    this.onplay?.();
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.onpause?.();
  }
  load() {}
  removeAttribute() {}
  reach(seconds: number) {
    this.currentTime = seconds;
    this.ontimeupdate?.();
  }
}
vi.stubGlobal("Audio", FakeAudio);

const { useTTSStore } = await import("../../../store/tts");
const { closeChatAudio, useChatAudioStore } = await import("../../../store/chatAudio");
const { useTabSoundStore } = await import("../../../store/tabSound");
const { ConversationScopeContext } = await import("../conversationScope");
const { MediaAudio } = await import("./MediaAudio");
type Scope = import("../conversationScope").ConversationScope;

const scope = { openFile: vi.fn(), scroller: createRef(), projectName: "app", terminalId: "%1" } as unknown as Scope;
const welcome = { path: "/p/welcome.mp3", kind: "audio" as const, made: true, duration: 38, version: 1 };
const other = { path: "/p/other.wav", kind: "audio" as const, made: true, version: 1 };

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  made.length = 0;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    closeChatAudio(scope.scroller);
    root.unmount();
  });
  useChatAudioStore.setState({ tracks: {}, failed: new Set() });
  container.remove();
});

const show = (...media: Parameters<typeof MediaAudio>[0]["media"][]) =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        {media.map((m) => (
          <MediaAudio key={m.path} media={m} />
        ))}
      </ConversationScopeContext.Provider>,
    ),
  );
const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

describe("a sound in a reply", () => {
  it("reads nothing until it's played, then shows where it is", () => {
    show(welcome);
    expect(made).toHaveLength(0);
    expect(container.textContent).toBe("0:000:38welcome.mp3");
    act(() => button("Play welcome.mp3")!.click());
    expect(made[0].src).toBe("lpm-media:///p/welcome.mp3");
    act(() => made[0].reach(12.6));
    expect(container.textContent).toBe("0:120:38welcome.mp3");
    act(() => button("Pause welcome.mp3")!.click());
    expect(made[0].paused).toBe(true);
    act(() => button("Play welcome.mp3")!.click());
    expect(made).toHaveLength(1);
  });

  it("marks its tab only while it plays", () => {
    const tabs = () => [...useTabSoundStore.getState().tabs.values()].map((t) => t.terminalId);
    show(welcome);
    act(() => button("Play welcome.mp3")!.click());
    expect(tabs()).toEqual(["%1"]);
    act(() => button("Pause welcome.mp3")!.click());
    expect(tabs()).toEqual([]);
    act(() => button("Play welcome.mp3")!.click());
    act(() => closeChatAudio(scope.scroller));
    expect(tabs()).toEqual([]);
  });

  it("stops another sound and a reply being read aloud", () => {
    const stopReading = vi.fn(() => useTTSStore.setState({ status: "idle" }));
    useTTSStore.setState({ stopReading, status: "playing" });
    show(welcome, other);
    act(() => button("Play welcome.mp3")!.click());
    act(() => made[0].reach(5));
    act(() => button("Play other.wav")!.click());
    expect(stopReading).toHaveBeenCalledTimes(1);
    expect(made[0].paused).toBe(true);
    expect(made[1].paused).toBe(false);
    expect(button("Play welcome.mp3")).not.toBeNull();
    expect(container.textContent).toContain("0:05");
    act(() => useTTSStore.setState({ status: "loading" }));
    expect(made[1].paused).toBe(true);
    act(() => useTTSStore.setState({ status: "idle" }));
  });

  it("goes along the line with the arrow keys", () => {
    show(welcome);
    act(() => button("Play welcome.mp3")!.click());
    act(() => made[0].onloadedmetadata?.());
    const line = container.querySelector('[role="slider"]')!;
    act(() => void line.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(made[0].currentTime).toBe(5);
    expect(line.getAttribute("aria-valuetext")).toBe("0:05 of 0:38");
  });

  it("names a file that's gone and says so", () => {
    show({ ...welcome, gone: true });
    expect(container.textContent).toBe("Moved or deletedwelcome.mp3");
    expect(button("Play welcome.mp3")!.disabled).toBe(true);
    show(other);
    act(() => button("Play other.wav")!.click());
    act(() => made[0].onerror?.());
    expect(container.textContent).toBe("Moved or deletedother.wav");
    act(() => button("Play other.wav")!.click());
    expect(made).toHaveLength(2);
    expect(button("Pause other.wav")).not.toBeNull();
  });

  it("opens the file from its name, and stops with its chat", () => {
    show(welcome);
    act(() => button("Open welcome.mp3")!.click());
    expect(scope.openFile).toHaveBeenCalledWith("/p/welcome.mp3");
    act(() => button("Play welcome.mp3")!.click());
    act(() => closeChatAudio({}));
    expect(made[0].paused).toBe(false);
    act(() => closeChatAudio(scope.scroller));
    expect(made[0].paused).toBe(true);
  });
});
