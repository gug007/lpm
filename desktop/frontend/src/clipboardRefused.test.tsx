// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const LINES = vi.hoisted(() => ["building…", "done"]);
const calls = vi.hoisted(() => ({
  copy: vi.fn<(text: string) => Promise<void>>(),
  error: vi.fn(),
}));

vi.mock("../bridge/commands", async (original) => ({
  ...(await original<typeof import("../bridge/commands")>()),
  SetClipboardText: calls.copy,
}));
vi.mock("./notifications/toast", () => ({ toast: { error: calls.error, success: vi.fn() } }));
vi.mock("./store/backgroundRuns", () => ({
  getBackgroundRunLines: () => LINES,
  subscribeBackgroundRun: () => () => {},
  clearBackgroundRun: () => {},
}));

import { AgentToolsManualSetup } from "./components/AgentToolsManualSetup";
import { BackgroundRunToast } from "./components/BackgroundRunToast";
import { InviteChip } from "./components/connections/InviteChip";
import { CopyCodeButton } from "./components/mobile/CopyCodeButton";
import { CopyMessageButton } from "./components/project-detail/jobs/CopyMessageButton";
import { SharedTabEndedCard } from "./components/share/SharedTabEndedCard";
import { ServiceCommand } from "./components/terminal/ServiceCommand";
import { ToastCopyButton } from "./notifications/ToastCopyButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const BUTTONS: [string, React.ReactNode, string][] = [
  [
    "a background run's toast",
    <BackgroundRunToast
      runId="r1"
      label="Build"
      status="success"
      startedAt={0}
      endedAt={1000}
      onCancel={noop}
      onExpand={noop}
      onResize={noop}
      onDismiss={noop}
    />,
    LINES.join("\n"),
  ],
  ["a service's command", <ServiceCommand cmd="npm run dev" />, "npm run dev"],
  ["a machine's invite", <InviteChip invite="lpm-invite" />, "lpm-invite"],
  ["a pairing code", <CopyCodeButton code="123456" />, "123456"],
  ["an automation's message", <CopyMessageButton text="All green" />, "All green"],
  ["an agent tool's command", <AgentToolsManualSetup />, ""],
  ["a toast's text", <ToastCopyButton text="boom" />, "boom"],
  ["an ended shared tab", <SharedTabEndedCard title="Ended" onCopy={() => "out"} onRemove={noop} />, "out"],
];

let host: HTMLElement;
let unmount: () => void;

// Clicks the node's copy button; true when it showed anything new, as a button
// that says "Copied" does.
async function click(node: React.ReactNode) {
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(node));
  const before = host.innerHTML;
  await act(async () => host.querySelector("button")!.click());
  return host.innerHTML !== before;
}

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  calls.copy.mockReset();
  calls.error.mockReset();
  // What WKWebView answers to a write it doesn't tie to a click.
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
    new DOMException("The request is not allowed by the user agent", "NotAllowedError"),
  );
});

afterEach(() => {
  unmount();
  host.remove();
  vi.restoreAllMocks();
});

it.each(BUTTONS)("copies %s when the webview refuses clipboard writes", async (_name, node, text) => {
  calls.copy.mockResolvedValue();
  await click(node);
  expect(calls.copy).toHaveBeenCalledTimes(1);
  if (text) expect(calls.copy).toHaveBeenCalledWith(text);
  expect(calls.error).not.toHaveBeenCalled();
});

it.each(BUTTONS)("doesn't claim to have copied %s when nothing could", async (_name, node) => {
  calls.copy.mockRejectedValue("pbcopy exited with exit status: 1");
  expect(await click(node)).toBe(false);
  expect(calls.error).toHaveBeenCalledWith("Copy failed");
});
