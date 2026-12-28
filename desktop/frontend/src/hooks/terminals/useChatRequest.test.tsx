// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentSessionSummary } from "../../agentSessions";
import { useChatRequest } from "./useChatRequest";

const session: AgentSessionSummary = { provider: "claude", sessionId: "a", title: "Checkout work", updatedAt: 5 };
const openChat = vi.fn();
let root: Root;
let request: ReturnType<typeof useChatRequest>;

function Harness({ tabsComing }: { tabsComing: boolean }) {
  request = useChatRequest(tabsComing, openChat);
  return null;
}
const render = (tabsComing: boolean) => act(() => root.render(<Harness tabsComing={tabsComing} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  openChat.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("opens a chat at once in a project with no tabs", () => {
  render(false);
  act(() => request(session, "tax"));
  expect(openChat.mock.calls).toEqual([[session, "tax"]]);
});

it("waits for tabs still coming in, one of which may hold it, and asks once", () => {
  render(true);
  act(() => request(session, "tax"));
  expect(openChat).not.toHaveBeenCalled();
  render(false);
  render(true);
  render(false);
  expect(openChat).toHaveBeenCalledTimes(1);
});
