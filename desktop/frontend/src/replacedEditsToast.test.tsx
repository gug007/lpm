// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "./notifications/types";

const mocks = vi.hoisted(() => ({
  putBack: vi.fn(),
  toast: { info: vi.fn(), success: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<typeof import("../bridge/commands")>()),
  FollowPutBack: mocks.putBack,
}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));

import { announceReplaced, noteEditsBack } from "./replacedEditsToast";
import { useReplacedEdits } from "./store/replacedEdits";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let shown: { title: ReactNode; options: ToastOptions } | null;

const text = () => container.textContent ?? "";
const buttons = () => [...container.querySelectorAll("button")];
const draw = () => act(async () => root.render(shown?.options.content ?? null));
const press = async (n = 0) => {
  await act(async () => buttons()[n].click());
  await draw();
};
const replaced = async (id: string, files = ["a.txt"], count = files.length) => {
  await act(async () =>
    announceReplaced({ project: "web-sync", slug: "aaaaaaaa", replaced: { id, files, count } }, "Mac Studio"),
  );
  await draw();
};

beforeEach(() => {
  vi.clearAllMocks();
  shown = null;
  mocks.toast.info.mockImplementation((title: ReactNode, options: ToastOptions) => (shown = { title, options }));
  mocks.toast.dismiss.mockImplementation(() => {
    const closed = shown;
    shown = null;
    closed?.options.onClose?.();
  });
  useReplacedEdits.setState({ copies: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("replaced local changes", () => {
  it("stay on offer until the message is closed", async () => {
    await replaced("1000");
    expect(shown?.title).toBe("Replaced local changes in web-sync");
    expect(shown?.options.description).toBe("Mac Studio's version is here now. Yours was saved first.");
    expect(shown?.options.duration).toBe(Infinity);
    expect(buttons().map((b) => b.textContent)).toEqual(["Put mine back"]);
  });

  it("go back once however often the button is pressed", async () => {
    let answer!: (value: unknown) => void;
    mocks.putBack.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await replaced("1000");
    await press();
    await press();
    expect(mocks.putBack).toHaveBeenCalledExactlyOnceWith("web-sync", "1000", false);
    expect(buttons()[0].textContent).toBe("Putting them back…");
    await act(async () => answer({ status: "done", paused: true }));
    expect(shown).toBeNull();
    expect(mocks.toast.success).toHaveBeenCalledWith("Your changes are back in web-sync", {
      description: "Syncing from Mac Studio is paused, so they stay.",
    });
  });

  it("say what is in the way, and touch it only when asked", async () => {
    mocks.putBack.mockResolvedValueOnce({
      status: "inTheWay",
      paused: true,
      files: ["src/a.txt", "b.txt", "c.txt"],
      count: 3,
      commits: false,
      ignored: false,
    });
    await replaced("1000");
    await press();
    expect(text()).toContain("You've changed a.txt and 2 more here since, so nothing was touched.");
    expect(shown).not.toBeNull();
    mocks.putBack.mockResolvedValueOnce({
      status: "done",
      paused: true,
      swapped: { id: "2000", files: ["a.txt"], count: 1 },
    });
    expect(buttons()[0].textContent).toBe("Save those and put mine back");
    await press();
    expect(mocks.putBack).toHaveBeenLastCalledWith("web-sync", "1000", true);
    const { action, description } = mocks.toast.success.mock.calls[0][1];
    expect(description).toContain("What was here is saved too.");
    mocks.putBack.mockResolvedValueOnce({ status: "done", paused: true });
    await act(async () => action.onClick());
    expect(mocks.putBack).toHaveBeenLastCalledWith("web-sync", "2000", false);
  });

  it("don't offer to save over what can't be saved", async () => {
    mocks.putBack.mockResolvedValue({
      status: "inTheWay",
      paused: true,
      files: ["out.dat"],
      count: 1,
      commits: false,
      ignored: true,
    });
    await replaced("1000");
    await press();
    expect(text()).toContain("Move it, then try again.");
    await press();
    expect(mocks.putBack).toHaveBeenLastCalledWith("web-sync", "1000", false);
  });

  it("say plainly that they couldn't go back, and can be tried again", async () => {
    mocks.putBack.mockRejectedValueOnce("Git is busy in this folder. Try again in a moment.");
    await replaced("1000");
    await press();
    expect(text()).toContain(
      "Couldn't put them back. Git is busy in this folder. Try again in a moment. They're still saved.",
    );
    mocks.putBack.mockResolvedValueOnce({ status: "gone", paused: false });
    await press();
    expect(text()).toContain("no longer saved");
    expect(buttons()).toHaveLength(0);
  });

  it("are listed apart when a second sync replaced others", async () => {
    await replaced("1000", ["notes.md"]);
    await replaced("2000", ["b.txt", "c.txt"]);
    expect(buttons()).toHaveLength(2);
    expect(text()).toContain("notes.md");
    expect(text()).toContain("b.txt and c.txt");
    await replaced("3000", ["b.txt", "c.txt"]);
    expect(buttons()).toHaveLength(2);
    mocks.putBack.mockResolvedValue({ status: "done", paused: true });
    await press(1);
    expect(mocks.putBack).toHaveBeenCalledWith("web-sync", "1000", false);
    expect(buttons()).toHaveLength(1);
  });

  it("leave every window once they are back in one", async () => {
    await replaced("1000");
    await act(async () => noteEditsBack("web-sync", "1000"));
    expect(shown).toBeNull();
    noteEditsBack("web-sync", "1000");
    expect(mocks.toast.info).toHaveBeenCalledOnce();
  });
});
