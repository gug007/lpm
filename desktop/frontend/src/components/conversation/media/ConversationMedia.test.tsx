// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReplyMedia } from "../../../conversation/types";
import { parseMakingVideos } from "../../../makingVideos";
import { useMakingVideosStore } from "../../../store/makingVideos";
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
  mention: vi.fn(),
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
  HTMLMediaElement.prototype.canPlayType = () => "maybe";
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
    expect(order()).toEqual(["Here it is.", "hero.png", "two.png"]);
    expect(label("shot.png, full window")).not.toBeNull();
  });

  it("puts one of several into the message, and a click still opens it", () => {
    show([hero, { path: "/p/two.png", kind: "image", made: true }]);
    const use = () => container.querySelectorAll<HTMLButtonElement>('[aria-label="Use in message"]');
    act(() => use()[1].click());
    expect(scope.mention).toHaveBeenCalledWith("/p/two.png");
    expect(container.querySelectorAll('[aria-label="Copy image"]')).toHaveLength(2);
    act(() => label("two.png, full window")!.click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("keeps a long name's ending", () => {
    const name = "an-envelope-with-a-paper-sheet-flat-soft-blue-2.png";
    show([hero, { path: `/p/${name}`, kind: "image", made: true }]);
    const shown = container.querySelector(`[title="${name}"] span:last-child`);
    expect(shown!.textContent).toBe("lue-2.png");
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

  it("takes the video as opened once it plays, in the reply or at full window", () => {
    const ready = (id: string) => ({ id, project: "app", stage: "ready", path: `${id}/how.mp4` });
    const opened = () => [...useMakingVideosStore.getState().opened];
    const plays = (el: Element | null) => act(() => void el!.dispatchEvent(new Event("play", { bubbles: true })));
    useMakingVideosStore.setState({ videos: parseMakingVideos([ready("/v/how"), ready("/v/other")]), opened: new Set() });
    show([{ path: "/v/how/how.mp4", kind: "video", made: true, duration: 68 }]);
    act(() => label("Play how.mp4")!.click());
    expect(opened()).toEqual([]);
    plays(container.querySelector("video"));
    expect(opened()).toEqual(["/v/how"]);

    act(() => useMakingVideosStore.setState({ opened: new Set() }));
    act(() => label("Full window")!.click());
    plays(document.querySelector("video[controls]"));
    expect(opened()).toEqual(["/v/how"]);
  });
});
