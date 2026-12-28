import { expect, it, vi } from "vitest";
import { forwardedTo } from "../conversation/agentsTray";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";

const saveDraft = vi.hoisted(() => vi.fn(async (_draft: { text: string }) => ({ id: "d1" })));
vi.mock("../../bridge/runtime", () => ({ EventsEmit: () => {}, EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return Object.fromEntries(names.map((name) => [name, async () => null]));
});
vi.mock("../notifications/toast", () => ({ toast: vi.fn() }));
vi.mock("../store/messageHistory", () => ({ saveDraft }));

import { enableCloseout, onTerminalsClosed } from "./closeout";

it("keeps a closed tab's message for an agent as a draft of what was written", async () => {
  const item = {
    id: "p1",
    projectName: "web",
    historyKey: "h1",
    terminalLabel: "Claude",
    text: forwardedTo("reviewer", "Check the footer"),
    images: {},
  } as ScheduledPrompt;
  useSendLater.setState({ items: [item] });
  const disable = enableCloseout();
  onTerminalsClosed("web", ["h1"]);
  await vi.waitFor(() => expect(saveDraft).toHaveBeenCalledOnce());
  expect(saveDraft.mock.calls[0][0]).toMatchObject({ text: "Check the footer", projectName: "web" });
  disable();
});
