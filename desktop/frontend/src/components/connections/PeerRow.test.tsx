// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../../peer/usePeerState";
import { useAppStore } from "../../store/app";
import { useDisk } from "../../store/disk";
import { useMacUpdates } from "../../store/macUpdates";

const mocks = vi.hoisted(() => ({
  reconnect: vi.fn(() => Promise.resolve()),
  setEnabled: vi.fn(() => Promise.resolve()),
  updateHost: vi.fn(() => Promise.resolve()),
  updateMac: vi.fn(() => new Promise(() => {})),
  invoke: vi.fn((_slug?: string, _command?: string): Promise<unknown> => Promise.resolve(null)),
  wake: vi.fn(() => Promise.resolve()),
  copy: vi.fn((_text: string) => Promise.resolve(true)),
  checkAddress: vi.fn((): Promise<unknown> => new Promise(() => {})),
  setAddress: vi.fn(() => Promise.resolve()),
  addHost: vi.fn((): Promise<unknown> => new Promise(() => {})),
}));

vi.mock("../../../bridge/commands", () => ({
  PeerReconnect: mocks.reconnect,
  PeerSetAlias: vi.fn(() => Promise.resolve()),
  PeerSetEnabled: mocks.setEnabled,
  PeerUpdateHost: mocks.updateHost,
  PeerUpdateMac: mocks.updateMac,
  PeerCancelMacUpdate: vi.fn(() => Promise.resolve(true)),
  PeerMacUpdateImpact: vi.fn(() => Promise.resolve({ keeps: 0, stops: [], waits: [], hosting: true })),
  PeerScheduleMacUpdate: vi.fn(() => Promise.resolve()),
  PeerUnscheduleMacUpdate: vi.fn(() => Promise.resolve(true)),
  GetVersion: vi.fn(() => Promise.resolve("1.43.0")),
  PeerInvoke: mocks.invoke,
  PeerWake: mocks.wake,
  PeerCheckSshAddress: mocks.checkAddress,
  PeerSetSshAddress: mocks.setAddress,
  PeerAddSshHost: mocks.addHost,
}));

vi.mock("../../../bridge/runtime", () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: () => () => {},
  EventsOnReady: () => Promise.resolve(() => {}),
}));
vi.mock("../../copyToClipboard", () => ({ copyToClipboard: mocks.copy }));

const { PeerRow } = await import("./PeerRow");

const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "abcd1234",
  alias: "Studio",
  host: "10.0.0.2",
  port: 8766,
  enabled: true,
  connected: false,
  ...over,
});

let container: HTMLDivElement;
let root: Root;

const render = (p: PeerClient, appVersion = "") =>
  act(() => {
    root.render(
      <PeerRow
        peer={p}
        onRemove={vi.fn()}
        refresh={() => Promise.resolve()}
        appVersion={appVersion}
        onPairAgain={vi.fn()}
      />,
    );
  });

const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useMacUpdates.setState({}, true);
});

// The space is asked for a moment after the row shows; what it answers is drawn once `act` ends.
const diskAsked = () =>
  act(async () => {
    await vi.waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith("abcd1234", "machine_disk_space", {}));
  });

describe("PeerRow", () => {
  it("says what a failure means and keeps the raw error in the tooltip", () => {
    render(peer({ lastError: "Operation timed out (os error 60)" }));
    expect(container.textContent).toContain("Not responding");
    expect(container.textContent).not.toContain("os error 60");
    expect(container.querySelector('[title*="os error 60"]')).not.toBeNull();
  });

  it("offers a retry once a dial has failed, and takes it", () => {
    render(peer({ lastError: "Connection refused (os error 61)" }));
    act(() => button("Reconnect")?.click());
    expect(mocks.reconnect).toHaveBeenCalledWith("abcd1234");
  });

  it("offers to wake one that may only be asleep, and says it is doing that", () => {
    render(peer({ canWake: true, lastError: "Operation timed out (os error 60)" }));
    act(() => button("Wake")?.click());
    expect(mocks.wake).toHaveBeenCalledWith("abcd1234");
    render(peer({ canWake: true, waking: true }));
    expect(container.textContent).toContain("Waking it…");
    expect(button("Wake")).toBeUndefined();
    expect(button("Reconnect")).toBeUndefined();
  });

  // Interrupting a dial that is still in flight only makes it start over.
  it("keeps quiet while a connection is still being attempted", () => {
    render(peer());
    expect(container.textContent).toContain("Connecting…");
    expect(button("Reconnect")).toBeUndefined();
  });

  // A host answers a failed action with several lines whose useful one is rarely
  // the first — a known-hosts notice or a login banner comes ahead of the reason.
  it("shows all of a failed action's output, and keeps reporting the machine", async () => {
    const refused = Promise.reject(
      "Warning: Permanently added '[localhost]:34275' to the list of known hosts.\nPermission denied (publickey).",
    );
    refused.catch(() => {});
    mocks.updateHost.mockReturnValueOnce(refused);
    render(
      peer({ platform: "linux", sshHost: "localhost", version: "1.0.0", connected: true }),
      "1.2.0",
    );

    act(() => button("Update")?.click());
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((b) => b.textContent?.trim() === "Update" && !container.contains(b))
        ?.click();
    });

    const shown = [...container.querySelectorAll("p")].find((p) =>
      p.textContent?.includes("Permission denied (publickey)."),
    );
    // Clipping is what hid the reason behind the notice, so it is the thing to pin.
    expect(shown?.className).not.toContain("truncate");
    expect(container.textContent).toContain("Connected");
  });

  // A Linux desktop reached over SSH got its lpm from a package. Offering the
  // host installer there would put a second app beside it.
  it("offers no host update on a desktop, however far behind", () => {
    render(
      peer({
        platform: "linux",
        headless: false,
        sshHost: "me@workstation",
        version: "1.0.0",
        connected: true,
      }),
      "1.2.0",
    );
    expect(button("Update")).toBeUndefined();
    expect(container.textContent).not.toContain("update available");
    expect(container.querySelector(".lucide-server")).toBeNull();
  });

  it("keeps a Mac reached over SSH the update it always offered", () => {
    render(
      peer({
        platform: "macos",
        headless: false,
        sshHost: "me@mac",
        version: "1.0.0",
        connected: true,
      }),
      "1.2.0",
    );
    expect(button("Update")).toBeDefined();
  });

  it("still offers it on a headless host", () => {
    render(
      peer({
        platform: "linux",
        headless: true,
        sshHost: "root@box",
        version: "1.0.0",
        connected: true,
      }),
      "1.2.0",
    );
    expect(button("Update")).toBeDefined();
    expect(container.textContent).toContain("update available");
    expect(container.querySelector(".lucide-server")).not.toBeNull();
  });

  // Nobody clicked anything here: the app started it after updating itself.
  it("shows an automatic update in progress and offers no second one", () => {
    render(
      peer({
        platform: "linux",
        sshHost: "root@box",
        version: "1.0.0",
        connected: true,
        updating: true,
      }),
      "1.2.0",
    );
    expect(container.textContent).toContain("Updating lpm");
    expect(button("Update")).toBeUndefined();
  });

  it("says when an automatic update failed, and why", () => {
    render(
      peer({
        platform: "linux",
        sshHost: "root@box",
        version: "1.0.0",
        connected: true,
        updateError: "curl: (22) The requested URL returned error: 404",
      }),
      "1.2.0",
    );
    expect(container.textContent).toContain("Automatic update failed: curl: (22)");
    expect(container.textContent).toContain("Connected");
    expect(button("Update")).toBeDefined();
  });

  it("has nothing to retry on a peer that is switched off", () => {
    render(peer({ enabled: false, lastError: "Operation timed out (os error 60)" }));
    expect(container.textContent).toContain("Paused · its projects don't show here");
    expect(button("Resume")).toBeUndefined();
    expect(button("Reconnect")).toBeUndefined();
  });

  it("updates a paired Mac in one click, right in its status line", async () => {
    render(peer({ platform: "macos", version: "1.42.0", connected: true, supportsSelfUpdate: true, supportsUpdateReview: true }));
    await act(async () => {});
    expect(container.textContent).toContain("Connected · lpm 1.42.0 ·");
    await act(async () => button("Update to 1.43.0")!.click());
    expect(mocks.updateMac).toHaveBeenCalledWith("abcd1234");
    expect(container.textContent).toContain("Updating to 1.43.0 ·");
    expect(button("Cancel")).toBeDefined();
  });

  it("offers nothing to a Mac whose lpm predates being updated from here", async () => {
    render(peer({ platform: "macos", version: "1.42.0", connected: true }));
    await act(async () => {});
    expect(button("Update to 1.43.0")).toBeUndefined();
  });

  it("shows a connected host's free space, amber once it runs low", async () => {
    const GB = 1e9;
    mocks.invoke.mockImplementation((_slug?: string, command?: string) =>
      Promise.resolve(command === "machine_disk_space" ? { free: 6 * GB, total: 100 * GB, clones: false } : null),
    );
    render(peer({ platform: "linux", version: "1.0.0", connected: true }));
    await diskAsked();
    expect(container.textContent).toContain("Low on space: 6 GB free of 100 GB");
    mocks.invoke.mockReset().mockResolvedValue(null);
  });

  it("opens Disk space on a host that is low, if its lpm can be cleaned from here", async () => {
    const low = { free: 2e9, total: 42e9, clones: false };
    const host = peer({ platform: "linux", version: "1.0.0", connected: true });
    mocks.invoke.mockImplementation((_slug?: string, command?: string) =>
      command === "machine_disk_space" ? Promise.resolve(low) : Promise.reject("Command disk_places not found"),
    );
    render(host);
    await diskAsked();
    expect(container.textContent).toContain("Low on space");
    expect(button("Free up space")).toBeUndefined();

    act(() => root.unmount());
    root = createRoot(container);
    mocks.invoke.mockReset().mockImplementation((_slug?: string, command?: string) =>
      Promise.resolve(command === "machine_disk_space" ? low : []),
    );
    render(host);
    await diskAsked();
    act(() => button("Free up space")!.click());
    expect(useDisk.getState().machine).toBe("abcd1234");
    expect(useAppStore.getState().view).toBe("disk");
    mocks.invoke.mockReset().mockResolvedValue(null);
  });

  it("asks nothing of a host that's offline", async () => {
    mocks.invoke.mockClear();
    render(peer({ platform: "linux", connected: false }));
    await act(async () => {});
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

describe("a server reached over SSH", () => {
  const target = { host: "staging", user: "", port: 0, key: "" };
  const staging = (over: Partial<PeerClient> = {}) =>
    peer({ alias: "staging", platform: "linux", sshHost: "staging", sshTarget: target, tunnel: "down", ...over });
  const changed = staging({
    lastError: "staging doesn't match the identity this computer saved for it.",
    sshIdentity: { kind: "changed", command: "ssh-keygen -R '[10.0.0.7]:2222'" },
  });
  const dialog = () => document.body.querySelector<HTMLElement>("[role=dialog]");
  const inDialog = (label: string) =>
    [...dialog()!.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
  const openAddress = async () => {
    act(() => button("")!.click());
    const item = [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Change address…")!;
    await act(async () => item.click());
  };
  const type = (text: string) =>
    act(async () => {
      const input = dialog()!.querySelector("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  it("says in full when its new identity is safe, with the command to copy", async () => {
    render(changed);
    expect(container.textContent).toContain("Not connected: this server's identity changed");
    expect(container.textContent).toContain("If you reinstalled staging, or its address moved to another machine");
    expect(container.textContent).toContain("If neither is true, don't connect.");
    await act(async () => button("Copy")!.click());
    expect(mocks.copy).toHaveBeenCalledWith("ssh-keygen -R '[10.0.0.7]:2222'");
    expect(button("Copied")).toBeDefined();
    expect(mocks.checkAddress).not.toHaveBeenCalled();
  });

  it("keeps the warning up while a retry finds out", () => {
    render(changed);
    act(() => button("Reconnect")!.click());
    render(staging({ tunnel: "connecting" }));
    expect(container.textContent).toContain("Reconnecting…");
    expect(container.textContent).toContain("don't connect.");
  });

  it("warns about nothing for any other failure", () => {
    render(staging({ lastError: "staging didn't answer. Check that it's on." }));
    expect(container.textContent).not.toContain("intercepting");
  });

  it("shows the identity it answers with before trusting it, once none is saved", async () => {
    mocks.checkAddress.mockResolvedValueOnce({ needs: { kind: "trustHost", keyType: "ED25519", fingerprint: "SHA256:abc" } });
    render(staging({ sshIdentity: { kind: "unknown" } }));
    expect(container.textContent).not.toContain("intercepting");
    await act(async () => button("Check identity…")!.click());
    expect(mocks.checkAddress).toHaveBeenLastCalledWith("abcd1234", target, {});
    expect(dialog()!.textContent).toContain("SHA256:abc");
    expect(mocks.setAddress).not.toHaveBeenCalled();
    mocks.checkAddress.mockResolvedValueOnce({ target });
    await act(async () => inDialog("Trust and continue").click());
    expect(mocks.checkAddress).toHaveBeenLastCalledWith("abcd1234", target, { trustHost: true });
    expect(mocks.setAddress).toHaveBeenCalledWith("abcd1234", target);
    expect(dialog()).toBeNull();
  });

  it("changes its address only once the new one worked", async () => {
    render(staging());
    await openAddress();
    expect(dialog()!.querySelector("input")!.value).toBe("staging");
    expect(inDialog("Reconnect").disabled).toBe(true);
    await type("deploy@10.0.0.9 -p 2222");
    const moved = { host: "10.0.0.9", user: "deploy", port: 2222, key: "" };

    mocks.checkAddress.mockRejectedValueOnce("10.0.0.9 didn't answer.");
    await act(async () => inDialog("Reconnect").click());
    expect(mocks.checkAddress).toHaveBeenLastCalledWith("abcd1234", moved, {});
    expect(dialog()!.textContent).toContain("Nothing changed: staging still uses staging.");
    expect(inDialog("Keep old address")).toBeDefined();
    expect(mocks.setAddress).not.toHaveBeenCalled();

    mocks.checkAddress.mockResolvedValueOnce({ identity: { kind: "changed", command: "ssh-keygen -R 10.0.0.9" } });
    await act(async () => inDialog("Try again").click());
    expect(dialog()!.textContent).toContain("ssh-keygen -R 10.0.0.9");
    expect(dialog()!.textContent).toContain("don't connect.");
    expect(mocks.setAddress).not.toHaveBeenCalled();

    mocks.checkAddress.mockResolvedValueOnce({ target: moved });
    await act(async () => inDialog("Try again").click());
    expect(mocks.setAddress).toHaveBeenCalledWith("abcd1234", moved);
    expect(dialog()).toBeNull();
  });

  it("asks before using a server where no lpm answers", async () => {
    render(staging());
    await openAddress();
    await type("10.0.0.9");
    const quiet = { host: "10.0.0.9", user: "", port: 0, key: "" };
    mocks.checkAddress.mockResolvedValueOnce({ target: quiet, silent: true });
    await act(async () => inDialog("Reconnect").click());
    expect(dialog()!.textContent).toContain("no lpm answered there");
    expect(mocks.setAddress).not.toHaveBeenCalled();
    await act(async () => inDialog("Use it anyway").click());
    expect(mocks.setAddress).toHaveBeenCalledWith("abcd1234", quiet);
    expect(dialog()).toBeNull();
  });

  it("saves nothing when the window is closed while it tries", async () => {
    let found: (v: unknown) => void = () => {};
    mocks.checkAddress.mockReturnValueOnce(new Promise((resolve) => (found = resolve)));
    render(staging());
    await openAddress();
    await type("10.0.0.9");
    await act(async () => inDialog("Reconnect").click());
    await act(async () => inDialog("Cancel").click());
    await act(async () => found({ target }));
    expect(mocks.setAddress).not.toHaveBeenCalled();
  });

  it("is paired again over SSH, as nobody there can make an invite", async () => {
    render(staging({ lastError: "unauthorized" }));
    expect(button("Reconnect")).toBeUndefined();
    await act(async () => button("Pair again…")!.click());
    expect(mocks.addHost).not.toHaveBeenCalled();
    await act(async () => inDialog("Pair again").click());
    expect(mocks.addHost).toHaveBeenCalledWith(target, "", true, {}, expect.any(String));
  });

  it("has no address to change when it isn't reached over SSH", () => {
    render(peer({ platform: "linux" }));
    act(() => button("")!.click());
    expect(document.body.textContent).toContain("Rename…");
    expect(document.body.textContent).not.toContain("Change address…");
  });
});
