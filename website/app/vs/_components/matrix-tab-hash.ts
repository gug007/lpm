import { useSyncExternalStore } from "react";

export type MatrixTabId = "dev-stacks" | "agent-workspaces";

// The open tab is the address's hash, so a link can open either one. No hash,
// or any other, means the dev stacks, which is what the page is about.
export const AGENT_WORKSPACES_HASH = "agent-workspaces";

// replaceState fires no event, so a click tells subscribers itself.
const listeners = new Set<() => void>();

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("hashchange", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("hashchange", notify);
  };
}

const openTab = (): MatrixTabId =>
  window.location.hash === `#${AGENT_WORKSPACES_HASH}`
    ? "agent-workspaces"
    : "dev-stacks";

export const useOpenMatrixTab = (): MatrixTabId =>
  useSyncExternalStore(subscribe, openTab, () => "dev-stacks");

export function openMatrixTab(tab: MatrixTabId) {
  window.history.replaceState(
    null,
    "",
    tab === "agent-workspaces" ? `#${AGENT_WORKSPACES_HASH}` : "#matrix",
  );
  listeners.forEach((notify) => notify());
}
