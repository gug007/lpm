// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
  warning: vi.fn(),
  dismiss: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, cb: (event: { payload: unknown }) => void) => {
    mocks.listeners.set(name, cb);
    return () => mocks.listeners.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { warning: mocks.warning, dismiss: mocks.dismiss } }));
vi.mock("../mirror", () => ({ IS_MIRROR_WINDOW: false }));

import { useSshStatusWarnings } from "./useSshStatusWarnings";

function Host() {
  useSshStatusWarnings();
  return null;
}

let root: Root;
beforeEach(() => {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Host />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

const emit = (name: string, payload: unknown) => mocks.listeners.get(name)!({ payload });
const staging = { host: "deploy@staging:2222", hostLabel: "deploy@staging" };

it("stays until closed, and is told once per server and problem", () => {
  emit("ssh-status-undeliverable", { ...staging, reason: "tools" });
  emit("ssh-status-undeliverable", { ...staging, reason: "tools" });
  expect(mocks.warning).toHaveBeenCalledTimes(1);
  const [title, options] = mocks.warning.mock.calls[0];
  expect(title).toBe("Agents on deploy@staging can't show their status here");
  expect(options).not.toHaveProperty("duration");

  emit("ssh-status-undeliverable", { ...staging, reason: "forwarding" });
  emit("ssh-status-undeliverable", { host: "deploy@staging:22", hostLabel: "deploy@staging", reason: "tools" });
  expect(new Set(mocks.warning.mock.calls.map(([, o]) => o.id)).size).toBe(3);
});

it("goes by itself once that server's status comes through", () => {
  emit("ssh-status-undeliverable", { ...staging, reason: "tools" });
  emit("ssh-status-undeliverable", { host: "root@other:0", hostLabel: "root@other", reason: "tools" });
  emit("ssh-status-ok", { host: "deploy@staging:2222" });
  expect(mocks.dismiss.mock.calls).toEqual([["ssh-status:tools:deploy@staging:2222"]]);
});
