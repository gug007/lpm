// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  PeerShares: vi.fn(async () => []),
  PeerJoinedShares: vi.fn(async () => []),
  PeerInvoke: vi.fn(async () => []),
  reveal: vi.fn(),
  routedInvoke: vi.fn(async (): Promise<unknown[]> => []),
}));
vi.mock("../../../bridge/commands", () => ({
  PeerShares: mocks.PeerShares,
  PeerJoinedShares: mocks.PeerJoinedShares,
  PeerInvoke: mocks.PeerInvoke,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../palette/acts", () => ({ tabActs: { reveal: mocks.reveal } }));
vi.mock("../../peer/route", () => ({
  subscribeEveryPeer: () => () => {},
  watchConnectedPeers: () => () => {},
  routedInvoke: mocks.routedInvoke,
}));
vi.mock("../../store/app", () => ({
  useAppStore: (select: (s: unknown) => unknown) =>
    select({ projects: [{ name: "docs-site", label: "Docs" }, { name: "peer-abcd1234-api", label: "api" }] }),
}));

import { useTabShares, type HostedShare } from "../../store/tabShares";
import { SidebarSharedByYou } from "./SidebarSharedByYou";

const share = (over: Partial<HostedShare>): HostedShare => ({
  id: "s1",
  terminalId: "t1",
  project: "docs-site",
  label: "Claude",
  canType: false,
  invite: "",
  guests: [],
  waiting: [],
  ...over,
});
const guest = (id: string, connected: boolean) =>
  ({ id, name: id, connected, canType: false }) as HostedShare["guests"][number];

let root: Root;
const text = () => document.body.textContent ?? "";
const button = (name: string) => document.querySelector<HTMLButtonElement>(name)!;
const host = (hosted: HostedShare[]) => act(() => useTabShares.setState({ hosted }));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<SidebarSharedByYou />));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  useTabShares.setState({ hosted: [] });
});

it("is there only while something is shared, with who is watching", () => {
  expect(text()).toBe("");
  host([share({ guests: [guest("Priya", true), guest("Sam", true)] })]);
  expect(text()).toContain("Shared by you");
  expect(text()).toContain("Claude Docs");
  expect(button('[aria-label="2 watching"]')).not.toBeNull();
  host([share({ guests: [guest("Priya", true), guest("Sam", false)] })]);
  expect(button('[aria-label="1 watching"]')).not.toBeNull();
  host([share({})]);
  expect(text()).toContain("No one yet");
  host([share({ waiting: [{ id: "w", name: "Dana" }] })]);
  expect(text()).toContain("1 waiting");
  expect(text()).not.toContain("No one yet");
  host([]);
  expect(text()).toBe("");
});

it("opens the tab, also one shared on a connected computer", () => {
  host([share({}), share({ id: "s2", machine: "abcd1234", project: "api", terminalId: "peer-abcd1234-t9" })]);
  act(() => button('[title="Claude in Docs"]').click());
  expect(mocks.reveal).toHaveBeenLastCalledWith("docs-site", "t1");
  act(() => button('[title="Claude in api"]').click());
  expect(mocks.reveal).toHaveBeenLastCalledWith("peer-abcd1234-api", "peer-abcd1234-t9");
});

it("stops sharing that tab, and goes away with the last one", async () => {
  host([share({}), share({ id: "s2", terminalId: "t2", label: "Codex" })]);
  mocks.routedInvoke.mockResolvedValueOnce([share({ id: "s2", terminalId: "t2", label: "Codex" })]);
  await act(async () => button('[aria-label="Stop sharing Claude in Docs"]').click());
  expect(mocks.routedInvoke).toHaveBeenCalledWith("peer_share_stop", { id: "s1" });
  expect(text()).not.toContain("Claude");
  await act(async () => button('[aria-label="Stop sharing Codex in Docs"]').click());
  expect(text()).toBe("");
});
