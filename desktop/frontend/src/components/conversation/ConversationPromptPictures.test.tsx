// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({ AgentConversationImage: vi.fn() }));
vi.mock("../../../bridge/commands", () => commands);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../gallery/useGallerySrc", () => ({ useGallerySrc: () => () => null }));
vi.mock("../files/fileActions", () => ({ copyAbsolutePath: vi.fn(), revealInFinder: vi.fn() }));
const copyImage = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("./media/copyImage", () => ({ copyImage }));

import { ConversationPromptPictures } from "./ConversationPromptPictures";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const scope = { projectName: "app", session: { provider: "claude", sessionId: "s" } } as ConversationScope;
let host: HTMLDivElement;
let root: Root;

const button = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
const click = (name: string) => act(async () => button(name)!.click());
const press = (key: string) =>
  act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const viewed = () => document.querySelector<HTMLImageElement>("[role=dialog] img")?.src;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  commands.AgentConversationImage.mockImplementation(async (_p: string, _a: string, _s: string, _id: string, index: number) => {
    if (index === 1) throw new Error("gone");
    return { ok: true, mime: "image/png", data: `p${index}` };
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationPromptPictures item="p" count={3} />
      </ConversationScopeContext.Provider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("goes through the prompt's own pictures, past one that couldn't be read", async () => {
  await click("Image 1");
  expect(viewed()).toBe("data:image/png;base64,p0");
  expect(document.body.textContent).toContain("1 / 2");
  await press("ArrowRight");
  expect(viewed()).toBe("data:image/png;base64,p2");
  expect(document.body.textContent).toContain("Image 3");
  await press("ArrowRight");
  expect(viewed()).toBe("data:image/png;base64,p2");
});

it("copies the picture and offers no path, for it's in no file", async () => {
  await click("Image 3");
  await click("More");
  const named = (text: string) => [...document.querySelectorAll("button")].find((item) => item.textContent === text);
  expect(named("Copy path")).toBeUndefined();
  await act(async () => named("Copy image")!.click());
  expect(copyImage).toHaveBeenCalledWith("data:image/png;base64,p2");
});

it("shuts on Escape, back on the picture it opened from", async () => {
  button("Image 1")!.focus();
  await click("Image 1");
  await press("Escape");
  expect(viewed()).toBeUndefined();
  expect(document.activeElement).toBe(button("Image 1"));
});
