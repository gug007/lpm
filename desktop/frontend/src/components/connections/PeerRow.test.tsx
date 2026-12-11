// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../../peer/usePeerState";
import { useMacUpdates } from "../../store/macUpdates";

const mocks = vi.hoisted(() => ({
  reconnect: vi.fn(() => Promise.resolve()),
  setEnabled: vi.fn(() => Promise.resolve()),
  updateHost: vi.fn(() => Promise.resolve()),
  updateMac: vi.fn(() => new Promise(() => {})),
  invoke: vi.fn((): Promise<unknown> => Promise.resolve(null)),
  wake: vi.fn(() => Promise.resolve()),
}));

vi.mock("../../../bridge/commands", () => ({
  PeerReconnect: mocks.reconnect,
  PeerSetAlias: vi.fn(() => Promise.resolve()),
  PeerSetEnabled: mocks.setEnabled,
  PeerUpdateHost: mocks.updateHost,
  PeerUpdateMac: mocks.updateMac,
  PeerCancelMacUpdate: vi.fn(() => Promise.resolve(true)),
  GetVersion: vi.fn(() => Promise.resolve("1.43.0")),
  PeerInvoke: mocks.invoke,
  PeerWake: mocks.wake,
}));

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
    expect(container.textContent).toContain("Off");
    expect(button("Reconnect")).toBeUndefined();
  });

  it("updates a paired Mac in one click, right in its status line", async () => {
    render(peer({ platform: "macos", version: "1.42.0", connected: true, supportsSelfUpdate: true }));
    await act(async () => {});
    expect(container.textContent).toContain("Connected · lpm 1.42.0 ·");
    act(() => button("Update to 1.43.0")!.click());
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
    const GB = 1024 ** 3;
    mocks.invoke.mockResolvedValueOnce({ free: 6 * GB, total: 100 * GB, clones: false });
    render(peer({ platform: "linux", version: "1.0.0", connected: true }));
    await act(async () => {});
    expect(mocks.invoke).toHaveBeenCalledWith("abcd1234", "machine_disk_space", {});
    expect(container.textContent).toContain("Low on space: 6 GB free of 100 GB");
  });

  it("asks nothing of a host that's offline", async () => {
    mocks.invoke.mockClear();
    render(peer({ platform: "linux", connected: false }));
    await act(async () => {});
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
