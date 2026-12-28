// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReplyMedia } from "../../../conversation/types";
import { ConversationAnswer } from "../ConversationAnswer";
import { ConversationScopeContext, type ConversationScope } from "../conversationScope";

vi.mock("../../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create<{ status: string; source: string | null }>(() => ({ status: "idle", source: null })) };
});
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../../peer/usePeerState", () => ({
  usePeerState: () => ({ state: { peers: [] }, loaded: true }),
  peerAlias: () => "",
}));
vi.mock("../../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));
vi.mock("../ConversationMarkdown", () => ({ ConversationMarkdown: ({ text }: { text: string }) => <p>{text}</p> }));

let container: HTMLDivElement;
let root: Root;
const scope = {
  quote: vi.fn(),
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
} as unknown as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

function show(made: ReplyMedia[], named: ReplyMedia[] = []) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAnswer text="Here it is." reply media={[...made, ...named]} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const hero: ReplyMedia = { path: "/p/hero.png", kind: "image", made: true, width: 1536, height: 1024 };
const label = (text: string) => document.querySelector<HTMLElement>(`[aria-label="${text}"]`);
const order = () => [...container.querySelectorAll("figcaption, p")].map((el) => el.textContent);

describe("a reply's pictures and videos", () => {
  it("shows what lpm made under the words, named and in its own shape", () => {
    show([hero]);
    expect(order()).toEqual(["Here it is.", "hero.png"]);
    expect(label("hero.png, full window")!.style.aspectRatio).toMatch(/^1\.5/);
    expect(container.querySelector("img")!.getAttribute("src")).toBe(`lpm-media://localhost/${encodeURIComponent("/p/hero.png")}`);
  });

  it("puts several in a grid and a screenshot it names under the words", () => {
    const other: ReplyMedia = { path: "/p/two.png", kind: "image", made: true };
    show([hero, other], [{ path: "/p/shot.png", kind: "image" }]);
    expect(order()).toEqual(["Here it is.", "2 images"]);
    expect(label("shot.png, full window")).not.toBeNull();
  });

  it("loads a picture again once its file is written again", () => {
    const src = () => container.querySelector("img")!.getAttribute("src");
    show([], [{ path: "/p/shot.png", kind: "image", version: 1 }]);
    const before = src();
    show([], [{ path: "/p/shot.png", kind: "image", version: 2 }]);
    expect(src()).not.toBe(before);
    expect(src()).toContain(encodeURIComponent("/p/shot.png"));
  });

  it("opens the reply's files at full window and steps through them", () => {
    show([hero], [{ path: "/p/shot.png", kind: "image" }]);
    act(() => label("hero.png, full window")!.click());
    expect(document.body.textContent).toContain("1 / 2");
    act(() => label("Next")!.click());
    expect(document.body.textContent).toContain("2 / 2");
    act(() => label("Close")!.click());
    expect(document.body.textContent).not.toContain("2 / 2");
  });

  it("shows a video's still and length until it plays", () => {
    show([{ path: "/v/how/how.mp4", kind: "video", made: true, duration: 68, poster: "/v/how/thumbnail.jpg" }]);
    expect(label("Play how.mp4")).not.toBeNull();
    expect(container.textContent).toContain("1:08");
    expect(container.querySelector("video")).toBeNull();
  });
});
