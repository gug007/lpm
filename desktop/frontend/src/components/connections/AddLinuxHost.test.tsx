// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SetupOutcome, SetupProgress } from "../../peer/serverSetup";

const mocks = vi.hoisted(() => ({ add: vi.fn(), progress: null as unknown as (p: unknown) => void }));
vi.mock("../../../bridge/commands", () => ({ PeerAddSshHost: mocks.add, ListSSHHosts: async () => [] }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: () => () => {},
  EventsOnReady: async (_: string, on: (p: unknown) => void) => {
    mocks.progress = on;
    return () => {};
  },
}));
vi.mock("../../store/app", () => ({ useAppStore: () => () => {} }));

import { AddLinuxHost } from "./AddLinuxHost";

const MB = 1024 * 1024;
let container: HTMLDivElement;
let root: Root;
let end: (outcome: SetupOutcome) => void;
const refresh = vi.fn(async () => {});

const row = () => container.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
const press = (button: HTMLElement) => act(async () => button.click());
const send = (p: Omit<SetupProgress, "id">) =>
  act(async () => mocks.progress({ id: mocks.add.mock.calls.at(-1)![4], ...p }));
const finish = (outcome: SetupOutcome) => act(async () => end(outcome));

async function connect() {
  await press(row());
  const field = container.querySelector<HTMLInputElement>('input[placeholder="user@server"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "deploy@build-server");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(row().textContent).toContain("Cancel");
  await press([...container.querySelectorAll("button")].find((b) => b.textContent === "Connect")!);
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.add.mockImplementation(() => new Promise<SetupOutcome>((resolve) => (end = resolve)));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<AddLinuxHost refresh={refresh} />));
  await connect();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a server setup folded away", () => {
  it("is hidden, not cancelled, and the row follows it until the server is added", async () => {
    expect(row().textContent).toContain("Hide");
    await press(row());
    await send({ step: "download", state: "active", bytes: 18 * MB, total: 37 * MB });
    expect(row().textContent).toBe("Setting up build-serverDownloading lpm · 18 of 37 MBShow");
    await send({ step: "install", state: "active", detail: "Starting lpm" });
    expect(row().textContent).toContain("Installing lpm · Starting lpm");

    await press(row());
    expect(container.querySelector('[data-step="install"]')).not.toBeNull();
    await press(row());
    await finish({ paired: { slug: "abcdef12" } });
    expect(refresh).toHaveBeenCalled();
    expect(row().textContent).toContain("Add a Linux host");
    expect(row().getAttribute("aria-expanded")).toBe("false");
  });

  it("opens by itself on a question, without taking the keyboard, and Cancel ends it", async () => {
    await press(row());
    await finish({ needs: { kind: "sudoPassword", retry: false } });
    const password = container.querySelector<HTMLInputElement>('input[type="password"]')!;
    expect(password).not.toBeNull();
    expect(document.activeElement).not.toBe(password);
    expect(row().textContent).toContain("Cancel");
    await press(row());
    await press(row());
    expect(container.querySelector('input[type="password"]')).toBeNull();
  });

  it("opens by itself when it fails, and stays folded once put away", async () => {
    await press(row());
    await finish({ stopped: { words: "No space left on build-server." } });
    expect(container.textContent).toContain("No space left on build-server.");
    expect(row().textContent).toContain("Cancel");
    await press(row());
    expect(row().getAttribute("aria-expanded")).toBe("false");
    expect(row().textContent).toContain("Add a Linux host");
  });
});
