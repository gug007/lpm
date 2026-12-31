// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { MACHINE as M } from "../../machineWords";
import { isMac } from "../../platform";
import { encodeInvite } from "../../peer/invite";
import type { PeerHostState } from "../../peer/usePeerState";

const mocks = vi.hoisted(() => ({
  commands: {} as Record<string, ReturnType<typeof vi.fn>>,
  handlers: new Map<string, Set<(payload: unknown) => void>>(),
}));

vi.mock("../../../bridge/commands", () =>
  new Proxy(
    {},
    {
      has: () => true,
      get: (_t, prop: string) =>
        prop === "then" ? undefined : (mocks.commands[prop] ??= vi.fn().mockResolvedValue(undefined)),
    },
  ),
);
vi.mock("../../../bridge/runtime", () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    const set = mocks.handlers.get(name) ?? new Set();
    set.add(cb);
    mocks.handlers.set(name, set);
    return () => set.delete(cb);
  },
}));

import { MachinesSection } from "./MachinesSection";

const HOST: PeerHostState = {
  enabled: true,
  port: 8766,
  running: true,
  guestsOnly: false,
  hostId: "here",
  lanHost: "10.0.0.2",
  pairing: null,
  devices: [],
  pairRequests: [],
};
const PAIRING = { code: "0D8B-B028", port: 8766, hosts: ["10.0.0.2"] };
const MINI = { id: "mini", name: "Mac mini", hosts: ["10.0.0.9"], port: 8766, dev: false };
const AIR = { id: "air", name: "Air", hosts: ["10.0.0.8"], port: 8766, dev: false };
const INVITE = encodeInvite({ hosts: ["10.0.0.9"], port: 8766, code: "K7Q2M9" });

let container: HTMLDivElement;
let root: Root;
const refresh = vi.fn(async () => {});

const command = (name: string) => (mocks.commands[name] ??= vi.fn().mockResolvedValue(undefined));
const flush = () => act(async () => {});
const emit = (event: string, payload?: unknown) =>
  act(async () => mocks.handlers.get(event)?.forEach((cb) => cb(payload)));
const show = (host: Partial<PeerHostState> = {}) =>
  act(async () => root.render(<MachinesSection macs={[]} peers={[]} host={{ ...HOST, ...host }} refresh={refresh} />));

const dialog = () => document.body.querySelector<HTMLElement>("[role=dialog]");
const button = (label: string, within: ParentNode = document.body) => {
  const found = [...within.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label || b.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`no button "${label}"`);
  return found;
};
const click = (label: string, within?: ParentNode) => act(async () => button(label, within).click());
// The whole row is the button, so its text holds more than the label.
const openAdd = () =>
  act(async () =>
    [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(`Add ${M.noun}…`))!.click(),
  );
const field = (label: string) => dialog()!.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const type = (input: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const later = () => {
  let settle!: { resolve: (v: unknown) => void; reject: (e: unknown) => void };
  const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
  return { promise, ...settle };
};

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  command("ReadClipboardText").mockResolvedValue("");
  command("PeerDiscoveryStart").mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  mocks.handlers.clear();
  for (const k of Object.keys(mocks.commands)) delete mocks.commands[k];
  vi.clearAllMocks();
});

describe("Add a Mac, On this network", () => {
  it("says how one gets listed until one is", async () => {
    await show({ enabled: false });
    await openAdd();
    expect(dialog()!.textContent).toContain(`No ${M.plural} found yet`);
    expect(dialog()!.textContent).toContain(`On ${M.otherMachine}, open lpm and turn on Allow control.`);
    await emit("peer-discovery", [MINI]);
    expect(dialog()!.textContent).not.toContain("found yet");
    expect(dialog()!.textContent).toContain("Mac mini");
  });

  it("doesn't promise anything while this computer has no network, or can't search", async () => {
    command("PeerDiscoveryStart").mockRejectedValue("the network can't be searched");
    await show({ lanHost: null });
    await openAdd();
    expect(dialog()!.textContent).toContain(`Can't look for ${M.plural} on this network`);

    command("PeerDiscoveryStart").mockResolvedValue([]);
    await click("Done");
    await openAdd();
    expect(dialog()!.textContent).toContain("doesn't seem to be on a network");
  });
});

describe("macOS keeping lpm off the network", () => {
  afterEach(() => vi.useRealTimers());

  it.runIf(isMac)("is said with the way to turn it on, until it is on", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    command("LocalNetworkBlocked").mockResolvedValue(true);
    await show();
    await openAdd();
    expect(dialog()!.textContent).toContain("macOS blocks it on this Mac.");
    await click("Open settings", dialog()!);
    expect(command("OpenLocalNetworkSettings")).toHaveBeenCalled();

    command("LocalNetworkBlocked").mockResolvedValue(false);
    await act(async () => void vi.advanceTimersByTime(3000));
    expect(dialog()!.textContent).toContain(`No ${M.plural} found yet`);
    expect(dialog()!.textContent).not.toContain("Open settings");
    const asked = command("LocalNetworkBlocked").mock.calls.length;
    await act(async () => void vi.advanceTimersByTime(60000));
    expect(command("LocalNetworkBlocked").mock.calls.length).toBe(asked);
  });

  it.skipIf(isMac)("is never asked about anywhere else", async () => {
    await show();
    await openAdd();
    expect(command("LocalNetworkBlocked")).not.toHaveBeenCalled();
  });
});

describe("a request to a nearby Mac", () => {
  it("shows its refusal on its own row, and not under the invite field", async () => {
    command("PeerPairRequest").mockRejectedValueOnce("pairing declined");
    await show();
    await emit("peer-discovery", [MINI, AIR]);
    await openAdd();
    await click("Connect to Mac mini", dialog()!);
    expect(dialog()!.textContent).toContain("Mac mini declined the request.");
    expect(dialog()!.querySelector("[role=alert]")).toBeNull();
    expect(button("Connect to Air", dialog()!).textContent).toBe("Connect");

    command("PeerPairRequest").mockReturnValue(new Promise(() => {}));
    await click("Try again with Mac mini", dialog()!);
    expect(dialog()!.textContent).not.toContain("declined");
    expect(dialog()!.textContent).toContain("Waiting for approval on Mac mini");
    expect(button("Connect to Air", dialog()!).disabled).toBe(true);
  });

  it("still says so once that Mac has left the network", async () => {
    const answer = later();
    command("PeerPairRequest").mockReturnValue(answer.promise);
    await show();
    await emit("peer-discovery", [MINI]);
    await click("Connect to Mac mini");
    await emit("peer-discovery", []);
    expect(container.textContent).toContain("Waiting for approval on Mac mini");
    await act(async () => answer.reject("pairing request timed out"));
    expect(container.textContent).toContain("Mac mini didn't answer in time.");
    expect(container.textContent).toContain("no longer sees it on this network");
  });

  it("never lands the answer or number of a cancelled one on the next", async () => {
    const first = later();
    command("PeerPairRequest").mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));
    await show();
    await emit("peer-discovery", [MINI, AIR]);
    await click("Connect to Mac mini");
    await click("Cancel the request to Mac mini");
    await click("Connect to Air");
    await emit("peer-pair-pending", { sas: "111111", host: MINI.hosts[0] });
    await act(async () => first.reject("could not reach that machine: connection timed out"));
    expect(container.textContent).not.toContain("111");
    expect(container.textContent).not.toContain("didn't answer");
    expect(container.textContent).toContain("Waiting for approval on Air");
    await emit("peer-pair-pending", { sas: "222333", host: AIR.hosts[0] });
    expect(container.textContent).toContain("222");
  });
});

describe("a Mac that opens this one and is nearby", () => {
  const devices = [{ id: "d1", name: "MacBook Air", hostId: "air" }];

  it("is one row that can do both, until it leaves the network", async () => {
    command("PeerPairRequest").mockReturnValue(new Promise(() => {}));
    await show({ devices });
    await emit("peer-discovery", [AIR]);
    expect(container.textContent).toContain(`Can open ${M.thisMachine}'s projects · nearby on this network`);
    expect(container.textContent?.match(/MacBook Air|Nearby on this network/g)).toEqual(["MacBook Air"]);
    await click("MacBook Air");
    expect(button("Remove access…")).toBeTruthy();
    await click("Connect to MacBook Air");
    expect(command("PeerPairRequest")).toHaveBeenCalledWith(AIR.hosts, 8766);

    await openAdd();
    expect(dialog()!.textContent).toContain("Waiting for approval on MacBook Air");
    await click("Cancel the request to MacBook Air", dialog()!);
    await click("Done");
    await emit("peer-discovery", []);
    expect(container.textContent).toContain(`Can open ${M.thisMachine}'s projects from over there`);
    expect(() => button("Connect to MacBook Air")).toThrow();
  });
});

describe("an invite that connects both ways", () => {
  const ALSO = `Also let it open ${M.thisMachine}`;
  const both = () => dialog()!.querySelector<HTMLInputElement>("label input[type=checkbox]");

  it("is offered once the invite is whole, unticked, saying what it turns on", async () => {
    command("PeerAdd").mockResolvedValue({ slug: "aaaa1111", opensThis: "yes" });
    await show({ enabled: false });
    await openAdd();
    expect(both()).toBeNull();
    await type(field(`Invite from ${M.otherMachine}`), INVITE);
    expect(both()!.checked).toBe(false);
    expect(dialog()!.textContent).toContain(ALSO);
    expect(dialog()!.textContent).toContain("Turns on Allow control, so other");

    await act(async () => both()!.click());
    await click("Connect", dialog()!);
    expect(command("PeerAdd")).toHaveBeenCalledWith(["10.0.0.9"], 8766, "K7Q2M9", "", undefined, true);
    expect(dialog()).toBeNull();
  });

  it("says when only the first way worked", async () => {
    const warned = vi.spyOn(toast, "warning").mockReturnValue("");
    command("PeerAdd").mockResolvedValue({ slug: "aaaa1111", name: "Air", opensThis: "tooOld" });
    await show();
    await openAdd();
    await type(field(`Invite from ${M.otherMachine}`), INVITE);
    expect(dialog()!.textContent).not.toContain("Turns on Allow control, so other");
    await act(async () => both()!.click());
    await click("Connect", dialog()!);
    expect(dialog()).toBeNull();
    expect(warned.mock.calls[0][0]).toBe(`Connected to Air, but it can't open ${M.thisMachine} yet`);
  });
});

describe("a failed invite", () => {
  const failOnce = async () => {
    command("PeerAdd").mockRejectedValueOnce("own invite");
    await type(field(`Invite from ${M.otherMachine}`), INVITE);
    await click("Connect", dialog()!);
  };

  it("keeps its message and the invite until something is typed", async () => {
    await show();
    await openAdd();
    await failOnce();
    expect(dialog()!.querySelector("[role=alert]")?.textContent).toContain("own invite");
    expect(field(`Invite from ${M.otherMachine}`).value).toBe(INVITE);
    await type(field(`Invite from ${M.otherMachine}`), "x");
    expect(dialog()!.querySelector("[role=alert]")).toBeNull();
  });

  it("leaves nothing behind when the dialog closes, even answering after that", async () => {
    await show();
    await openAdd();
    await failOnce();
    await click("Done");
    expect(document.body.textContent).not.toContain("own invite");

    const answer = later();
    command("PeerAdd").mockReturnValue(answer.promise);
    await openAdd();
    await type(field(`Invite from ${M.otherMachine}`), INVITE);
    await click("Connect", dialog()!);
    await click("Done");
    await openAdd();
    expect(field(`Invite from ${M.otherMachine}`).readOnly).toBe(false);
    await act(async () => answer.reject("own invite"));
    expect(document.body.textContent).not.toContain("own invite");
  });

  it("doesn't close a dialog opened after the one it was tried from", async () => {
    const answer = later();
    command("PeerAdd").mockReturnValue(answer.promise);
    await show();
    await openAdd();
    await type(field(`Invite from ${M.otherMachine}`), INVITE);
    await click("Connect", dialog()!);
    await click("Done");
    await openAdd();
    await act(async () => answer.resolve({ slug: "aaaa1111" }));
    expect(dialog()).not.toBeNull();
  });
});

describe("details typed by hand", () => {
  it("connects with the line pasted as the other computer shows it", async () => {
    command("PeerAdd").mockRejectedValue("own invite");
    await show();
    await openAdd();
    await click("Enter details manually", dialog()!);
    await type(field("Address"), "0D8B-B028 · 192.168.1.40:9000");
    await act(async () => [...dialog()!.querySelectorAll("button")].filter((b) => b.textContent === "Connect")[1].click());
    expect(command("PeerAdd")).toHaveBeenCalledWith(["192.168.1.40"], 9000, "0D8B-B028", "", undefined, false);
    expect([field("Address").value, field("Port").value, field("Pairing code").value]).toEqual([
      "192.168.1.40",
      "9000",
      "0D8B-B028",
    ]);
  });

  it("points at a port that can't be one instead of dropping it", async () => {
    await show();
    await openAdd();
    await click("Enter details manually", dialog()!);
    await type(field("Address"), "192.168.1.40:99999");
    await type(field("Pairing code"), "0D8B-B028");
    await act(async () => [...dialog()!.querySelectorAll("button")].filter((b) => b.textContent === "Connect")[1].click());
    expect(command("PeerAdd")).not.toHaveBeenCalled();
    expect(field("Address").value).toBe("192.168.1.40:99999");
    expect(dialog()!.textContent).toContain(`"99999" isn't a port.`);
  });
});

describe("who used the invite", () => {
  const AIR_DEVICE = { id: "d1", name: "MacBook Air", hostId: "air" };

  it("is named in the dialog until it closes, with the way to take it back", async () => {
    await show({ pairing: PAIRING });
    await openAdd();
    await emit("peer-invite-used", { id: "d1" });
    await show({ devices: [AIR_DEVICE] });
    expect(dialog()!.textContent).toContain(`MacBook Air joinedIt can open ${M.thisMachine}'s projects now.`);
    expect(dialog()!.textContent).not.toContain("Waiting for");
    await click("Remove access for MacBook Air…", dialog()!);
    expect(document.body.textContent).toContain(`need a new invite to open ${M.thisMachine} again`);
    await click("Remove access");
    expect(command("PeerHostRevokeDevice")).toHaveBeenCalledWith("d1");
    await show({ devices: [] });
    expect(dialog()!.textContent).not.toContain("joined");

    await show({ devices: [AIR_DEVICE] });
    await click("Done");
    await openAdd();
    expect(dialog()!.textContent).not.toContain("joined");
  });

  it("is nobody when the invite was cancelled, or a computer got in another way", async () => {
    await show({ pairing: PAIRING });
    await openAdd();
    command("PeerHostCancelPairing").mockResolvedValue({ enabled: true, inviteWithdrawn: true });
    await click("Cancel the invite", dialog()!);
    await show({ devices: [AIR_DEVICE] });
    expect(dialog()!.textContent).toContain("Invite cancelled.");
    expect(dialog()!.textContent).not.toContain("joined");
  });

  it("is waited for only so long, which the invite says", async () => {
    await show({ pairing: { ...PAIRING, expiresAt: Date.now() + 8.5 * 60_000 } });
    expect(container.textContent).toContain("Runs out in 9 minutes");
  });
});

describe("the invite and Allow control", () => {
  it("says creating one turns it on, only while it is off", async () => {
    await show({ enabled: false });
    await openAdd();
    expect(dialog()!.textContent).toContain("It also turns on Allow control");
    await show();
    expect(dialog()!.textContent).not.toContain("It also turns on Allow control");
  });

  it("says before and after a cancel what becomes of it", async () => {
    await show({ pairing: PAIRING, cancelTurnsControlOff: true });
    expect(container.textContent).toContain("cancelling turns it off again");
    command("PeerHostCancelPairing").mockResolvedValue({ enabled: false, inviteWithdrawn: true });
    await click("Cancel the invite");
    await show({ enabled: false });
    expect(container.textContent).toContain("Invite cancelled. Allow control is off again.");

    await show({ pairing: PAIRING, cancelTurnsControlOff: false });
    expect(container.textContent).toContain("Allow control stays on if you cancel it.");
    command("PeerHostCancelPairing").mockResolvedValue({ enabled: true, inviteWithdrawn: true });
    await click("Cancel the invite");
    await show();
    expect(container.textContent).toContain("Invite cancelled. Allow control is still on");
    await show({ enabled: false });
    expect(container.textContent).not.toContain("still on");
  });

  it("says when the invite couldn't be cancelled", async () => {
    command("PeerHostCancelPairing").mockRejectedValue("disk full");
    await show({ pairing: PAIRING });
    await click("Cancel the invite");
    await flush();
    expect(container.querySelector("[role=alert]")?.textContent).toBe("Couldn't cancel the invite: disk full");
  });
});
