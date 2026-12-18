// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Volume2 } from "lucide-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  copy: vi.fn<(text: string) => Promise<void>>(),
  error: vi.fn(),
}));

vi.mock("../../../bridge/commands", () => ({ SetClipboardText: calls.copy }));
vi.mock("../../notifications/toast", () => ({ toast: { error: calls.error } }));

import { ConversationEntryActions } from "./ConversationEntryActions";
import { copyAction } from "./copyAction";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  calls.copy.mockReset().mockResolvedValue(undefined);
  calls.error.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<ConversationEntryActions inline className="" actions={[copyAction(() => "the reply")]} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="Copy"]')!;
const status = () => host.querySelector('[role="status"]')!.textContent;
const tooltip = () => document.querySelector('[role="tooltip"]')?.textContent;

it("turns into a check that says Copied, then back to Copy", async () => {
  act(() => button().parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  expect(tooltip()).toBe("Copy");

  await act(async () => button().click());
  expect(calls.copy).toHaveBeenCalledWith("the reply");
  expect(status()).toBe("Copied");
  expect(tooltip()).toBe("Copied");
  expect(button().className).toContain("accent-green-text");

  act(() => vi.advanceTimersByTime(1500));
  expect(status()).toBe("");
  expect(tooltip()).toBe("Copy");
  expect(button().className).not.toContain("accent-green-text");
});

it("says on the button when the clipboard can't be reached, not in a toast", async () => {
  calls.copy.mockRejectedValueOnce("wl-copy exited with exit status: 1");
  await act(async () => button().click());
  expect(status()).toBe("Couldn't copy");
  expect(button().className).toContain("accent-red-text");
  expect(calls.error).not.toHaveBeenCalled();

  act(() => vi.advanceTimersByTime(1500));
  expect(status()).toBe("Couldn't copy");
  act(() => vi.advanceTimersByTime(1000));
  expect(status()).toBe("");
});

it("opens an action's card after a moment's rest in place of its label", () => {
  act(() =>
    root.render(
      <ConversationEntryActions
        inline
        className=""
        actions={[{ label: "Read aloud", icon: Volume2, onClick: () => {}, card: <span>Kokoro, OpenAI, Google</span> }]}
      />,
    ),
  );
  const read = host.querySelector<HTMLButtonElement>('button[aria-label="Read aloud"]')!;
  act(() => read.parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  expect(document.body.textContent).not.toContain("Kokoro, OpenAI, Google");

  act(() => vi.advanceTimersByTime(300));
  expect(document.body.textContent).toContain("Kokoro, OpenAI, Google");
  expect(tooltip()).toBeUndefined();
});
