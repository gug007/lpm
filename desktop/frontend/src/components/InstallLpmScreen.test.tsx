// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addSshHost: vi.fn(),
  peerState: vi.fn(),
  addProjectForPeer: vi.fn(),
  openSSHProjectFor: vi.fn(),
  copyToClipboard: vi.fn(async (_text: string) => true),
  progress: null as null | ((p: unknown) => void),
}));

vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select(mocks),
}));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: mocks.copyToClipboard }));
vi.mock("../../bridge/commands", () => ({
  ListSSHHosts: async () => [],
  PeerAddSshHost: mocks.addSshHost,
  PeerState: mocks.peerState,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOnReady: async (_event: string, cb: (p: unknown) => void) => {
    mocks.progress = cb;
    return () => {
      mocks.progress = null;
    };
  },
}));

import { InstallLpmScreen } from "./InstallLpmScreen";
import { SSH_TARGET_HINT } from "../peer/sshTarget";

let container: HTMLDivElement;
let root: Root;

function type(text: string) {
  const input = container.querySelector("input")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

async function connect() {
  await act(async () => container.querySelector("button")!.click());
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<InstallLpmScreen />));
  mocks.addSshHost.mockResolvedValue({ paired: { slug: "peer-1" } });
  mocks.peerState.mockResolvedValue({ peers: [{ slug: "peer-1", alias: "build-box", host: "10.0.0.5" }] });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("InstallLpmScreen", () => {
  it("installs lpm over SSH, then opens the picker on the paired server", async () => {
    type("deploy@10.0.0.5");
    await connect();

    expect(mocks.addSshHost).toHaveBeenCalledWith(
      { host: "10.0.0.5", user: "deploy", port: 0, key: "" },
      "",
      true,
      {},
      expect.any(String),
    );
    expect(mocks.addProjectForPeer).toHaveBeenCalledWith("peer-1", "build-box", true);
  });

  it("pairs with an lpm already there when told not to install it", async () => {
    type("deploy@10.0.0.5");
    act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    await connect();

    expect(mocks.addSshHost).toHaveBeenCalledWith(
      { host: "10.0.0.5", user: "deploy", port: 0, key: "" },
      "",
      false,
      {},
      expect.any(String),
    );
  });

  it("does not connect until the field holds a server", async () => {
    type("not a host");
    await connect();

    expect(mocks.addSshHost).not.toHaveBeenCalled();
  });

  it("connects with a pasted ssh command, and says so when it can't read one", async () => {
    type("ssh -J bastion deploy@web");
    expect(container.textContent).toContain(SSH_TARGET_HINT);

    type("ssh -p 2222 deploy@web");
    expect(container.textContent).not.toContain(SSH_TARGET_HINT);
    await connect();

    expect(mocks.addSshHost).toHaveBeenCalledWith(
      { host: "web", user: "deploy", port: 2222, key: "" },
      "",
      true,
      {},
      expect.any(String),
    );
  });

  it("shows the error and stays put when pairing fails", async () => {
    mocks.addSshHost.mockRejectedValue("lpm couldn't reach 10.0.0.5");
    type("deploy@10.0.0.5");
    await connect();

    expect(container.textContent).toContain("lpm couldn't reach 10.0.0.5");
    expect(button("Open a folder over SSH")).toBeUndefined();
    expect(mocks.addProjectForPeer).not.toHaveBeenCalled();
  });

  it("keeps a long installer failure in a box of its own, which Copy takes whole", async () => {
    const output = Array.from({ length: 30 }, (_, i) => `E: line ${i}`).join("\n");
    mocks.addSshHost.mockResolvedValue({
      stopped: { words: "The installer stopped on build-box. Its last lines:", output, unsupported: false },
    });
    type("deploy@build-box");
    await connect();

    expect(container.querySelector('[role="alert"]')!.textContent).toBe(
      "The installer stopped on build-box. Its last lines:",
    );
    expect(container.querySelector('[role="region"]')!.textContent).toBe(output);
    await act(async () => button("Copy")!.click());
    expect(mocks.copyToClipboard).toHaveBeenCalledWith(output);
    expect(button("Try again")).toBeDefined();
    expect(button("Open a folder over SSH")).toBeUndefined();
  });

  it("offers a folder over SSH on a server lpm can't run on", async () => {
    mocks.addSshHost.mockResolvedValue({
      stopped: { words: "build-box has an ARM processor.", unsupported: true, key: "~/.lpm/ssh/key" },
    });
    type("ssh -p 2222 deploy@build-box");
    await connect();
    expect(button("Try again")).toBeDefined();

    act(() => button("Open a folder over SSH")!.click());
    expect(mocks.openSSHProjectFor).toHaveBeenCalledWith({
      host: "build-box",
      user: "deploy",
      port: 2222,
      key: "~/.lpm/ssh/key",
    });

    type("deploy@another-box");
    expect(button("Open a folder over SSH")).toBeUndefined();
  });

  it("shows each step the server reports while it works", async () => {
    let finish: (v: unknown) => void = () => {};
    mocks.addSshHost.mockImplementation((_t, _a, _i, _answers, id: string) => {
      mocks.progress?.({ id, step: "reach", state: "done" });
      mocks.progress?.({ id: "another setup", step: "check", state: "done" });
      mocks.progress?.({ id, step: "download", state: "active", bytes: 12 * 1024 * 1024, total: 37 * 1024 * 1024 });
      return new Promise((resolve) => (finish = resolve));
    });
    type("deploy@10.0.0.5");
    await connect();

    const step = (name: string) => container.querySelector(`[data-step="${name}"]`)!;
    expect(step("reach").getAttribute("data-state")).toBe("done");
    expect(step("check").getAttribute("data-state")).toBe("todo");
    expect(step("download").textContent).toContain("Downloading lpm");
    expect(step("download").textContent).toContain("12 of 37 MB");
    expect(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("32");

    await act(async () => finish({ paired: { slug: "peer-1" } }));
    expect(mocks.addProjectForPeer).toHaveBeenCalledWith("peer-1", "build-box", true);
  });

  it("asks for the password the server wants, then runs again with it", async () => {
    mocks.addSshHost
      .mockResolvedValueOnce({ needs: { kind: "password", retry: false } })
      .mockResolvedValueOnce({ needs: { kind: "sudoPassword", retry: false } })
      .mockResolvedValueOnce({ paired: { slug: "peer-1" } });
    type("deploy@10.0.0.5");
    await connect();

    expect(container.textContent).toContain("Password for deploy@10.0.0.5");
    const password = () => container.querySelector<HTMLInputElement>('input[type="password"]')!;
    const enter = async (text: string) => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      act(() => {
        setValue.call(password(), text);
        password().dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => password().form!.requestSubmit());
    };
    await enter("hunter2");
    expect(mocks.addSshHost.mock.calls[1][3]).toEqual({ password: "hunter2" });

    expect(container.textContent).toContain("sudo password on 10.0.0.5");
    await enter("sudo-pw");
    expect(mocks.addSshHost.mock.calls[2][3]).toEqual({ password: "hunter2", sudoPassword: "sudo-pw" });
    expect(mocks.addProjectForPeer).toHaveBeenCalledWith("peer-1", "build-box", true);
  });

  it("shows a new server's fingerprint before trusting it", async () => {
    mocks.addSshHost
      .mockResolvedValueOnce({ needs: { kind: "trustHost", keyType: "ED25519", fingerprint: "SHA256:abc" } })
      .mockResolvedValueOnce({ paired: { slug: "peer-1" } });
    type("deploy@10.0.0.5");
    await connect();

    expect(container.textContent).toContain("hasn't connected to 10.0.0.5 before");
    expect(container.textContent).toContain("SHA256:abc");
    const trust = [...container.querySelectorAll("button")].find((b) => b.textContent === "Trust and continue")!;
    await act(async () => trust.click());
    expect(mocks.addSshHost.mock.calls[1][3]).toEqual({ trustHost: true });
  });

  it("forgets the answers when the question is cancelled", async () => {
    mocks.addSshHost.mockResolvedValue({ needs: { kind: "password", retry: false } });
    type("deploy@10.0.0.5");
    await connect();
    const cancel = [...container.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!;
    act(() => cancel.click());

    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(container.querySelector("[data-step]")).toBeNull();
    expect(container.querySelector<HTMLInputElement>("input")!.disabled).toBe(false);
  });

  it("leaves the picker alone when the screen is gone before pairing finishes", async () => {
    let finish: (v: { paired: { slug: string } }) => void = () => {};
    mocks.addSshHost.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    type("deploy@10.0.0.5");
    await connect();

    act(() => root.render(<></>));
    await act(async () => finish({ paired: { slug: "peer-1" } }));

    expect(mocks.addProjectForPeer).not.toHaveBeenCalled();
  });
});
