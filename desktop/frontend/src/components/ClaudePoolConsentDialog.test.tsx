// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ setPool: vi.fn() }));
vi.mock("../../bridge/commands", () => ({ SetClaudePool: mocks.setPool }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { useAccountsStore } from "../store/accounts";
import { useAppStore } from "../store/app";
import { useClaudePoolStore, type ClaudePool } from "../store/claudePool";
import type { ProjectInfo } from "../types";
import { ClaudePoolConsentDialog } from "./ClaudePoolConsentDialog";

const signedIn = (id: string, plan = "pro") => ({ id, signedIn: true, confirmed: false, email: `${id}@example.com`, plan });

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAppStore.setState({ projects: [{ name: "web" } as ProjectInfo] });
  useAccountsStore.setState({ accounts: ["work", "side", "spare"].map((id) => ({ id, label: id })), statuses: {} });
  useClaudePoolStore.setState({
    pool: {
      enabled: false,
      maxMembers: 3,
      main: ["default"],
      allowed: [],
      pools: [],
      accounts: [signedIn("default", "max"), signedIn("work", "team"), signedIn("side"), signedIn("spare")],
    } as unknown as ClaudePool,
  });
  mocks.setPool.mockReset().mockImplementation(async () => useClaudePoolStore.getState().pool);
});

afterEach(() => {
  act(() => useClaudePoolStore.getState().closeConsent());
  act(() => root.unmount());
  host.remove();
});

const boxes = () => [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
const click = (el: HTMLElement) => act(async () => el.click());

function ask() {
  act(() => root.render(<ClaudePoolConsentDialog />));
  act(() => useClaudePoolStore.getState().askConsent({ patch: { enabled: true } }));
}

it("ticks nothing for the person and turns on with the ones they tick", async () => {
  ask();
  expect(boxes().map((b) => b.checked)).toEqual([false, false, false, false]);
  expect(button("Turn on").disabled).toBe(true);
  await click(boxes()[0]);
  await click(boxes()[2]);
  await click(button("Turn on"));
  expect(mocks.setPool).toHaveBeenCalledWith({
    enabled: true,
    consent: true,
    confirm: ["default", "side"],
    main: ["default", "side"],
  });
});

it("says which account can be billed to its organization", () => {
  ask();
  const rows = boxes().map((b) => b.closest("label")!.textContent ?? "");
  expect(rows.map((text) => text.includes("billed to, its organization"))).toEqual([false, true, false, false]);
});

it("stops at three and says how to pick another", async () => {
  ask();
  for (const box of boxes().slice(0, 3)) await click(box);
  expect(boxes()[3].disabled).toBe(true);
  expect(document.body.textContent).toContain("Up to 3 accounts take turns. Untick one to pick another.");
  await click(boxes()[1]);
  expect(boxes()[3].disabled).toBe(false);
});

it("waits for an account a project's own list would start without", async () => {
  useClaudePoolStore.setState((s) => ({
    pool: { ...s.pool!, pools: [{ key: "project:web", project: "web", members: ["side"], current: null, pick: null }] },
  }));
  ask();
  await click(boxes()[0]);
  expect(button("Turn on").disabled).toBe(true);
  expect(document.body.textContent).toContain("web has a list of its own with side.");
  await click(boxes()[2]);
  expect(button("Turn on").disabled).toBe(false);
});
