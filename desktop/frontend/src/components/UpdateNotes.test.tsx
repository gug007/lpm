// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ notes: vi.fn<(since: string, until: string) => Promise<unknown>>() }));

vi.mock("../../bridge/commands", () => ({ ReleaseNotes: bridge.notes }));
vi.mock("../diagnostics", () => ({ logDiagnostic: vi.fn() }));

import { useReleaseNotes } from "../store/releaseNotes";
import { UpdateNotes } from "./UpdateNotes";

let host: HTMLDivElement;
let root: Root;
const onResize = vi.fn();

const release = (version: string, notes: string) => ({ version, notes, publishedAt: "", beta: false });
const render = () =>
  act(async () => root.render(<UpdateNotes since="0.8.6" until="0.8.8" onOpenPage={vi.fn()} onResize={onResize} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useReleaseNotes.setState({}, true);
  bridge.notes.mockReset();
  onResize.mockReset();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("UpdateNotes", () => {
  it("has the toast measured again once late notes arrive", async () => {
    let arrive!: (found: unknown) => void;
    bridge.notes.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await render();
    expect(host.textContent).toContain("Loading release notes…");
    onResize.mockClear();

    await act(async () => arrive({ releases: [release("0.8.8", "Chats reopen where you left off")], complete: true }));
    expect(host.textContent).toContain("Chats reopen where you left off");
    expect(host.textContent).not.toContain("0.8.8");
    expect(onResize).toHaveBeenCalled();
  });

  it("names each release when the update skipped some", async () => {
    bridge.notes.mockResolvedValue({ releases: [release("0.8.8", "Newer"), release("0.8.7", "Older")], complete: true });
    await render();
    expect(host.textContent).toContain("0.8.8Newer0.8.7Older");
  });

  it.each([
    ["Couldn't load the release notes.", () => Promise.reject(new Error("offline"))],
    ["No release notes for this update.", () => Promise.resolve({ releases: [release("0.8.8", "")], complete: true })],
  ])("still leads to GitHub when it says %s", async (words, answer) => {
    bridge.notes.mockImplementation(answer);
    await render();
    expect(host.textContent).toContain(words);
    expect(host.querySelector("button")!.textContent).toBe("Open on GitHub");
  });
});
