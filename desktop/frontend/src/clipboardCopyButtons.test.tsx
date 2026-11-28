// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  copy: vi.fn<(text: string) => Promise<void>>(),
  error: vi.fn(),
}));

vi.mock("../bridge/commands", () => ({ SetClipboardText: calls.copy }));
vi.mock("./notifications/toast", () => ({ toast: { error: calls.error } }));

import { ToastCopyButton } from "./notifications/ToastCopyButton";
import { SharedTabEndedCard } from "./components/share/SharedTabEndedCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickFirstButton(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  await act(async () => host.querySelector("button")!.click());
  const text = host.textContent;
  act(() => root.unmount());
  host.remove();
  return text;
}

it.each([
  ["the toast's copy button", <ToastCopyButton text="boom" />],
  ["an ended shared tab's copy button", <SharedTabEndedCard title="Ended" onCopy={() => "out"} onRemove={() => {}} />],
])("says so when %s can't reach the clipboard", async (_name, node) => {
  calls.copy.mockRejectedValueOnce("wl-copy exited with exit status: 1");
  calls.error.mockClear();
  const text = await clickFirstButton(node);
  expect(calls.error).toHaveBeenCalledWith("Copy failed");
  expect(text).not.toContain("Copied");
});
