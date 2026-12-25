// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerStatus } from "../peer/peerStatus";
import type { ProjectInfo } from "../types";

const mocks = vi.hoisted(() => ({
  hasPeerListing: vi.fn(() => false),
  clearSelection: vi.fn(),
  addProjectForPeer: vi.fn(),
  setAlias: vi.fn(() => Promise.resolve()),
  updateMac: vi.fn(() => new Promise(() => {})),
  openMachineSettings: vi.fn(),
  remotePair: vi.fn(() =>
    Promise.resolve({
      code: "AB12-CD34",
      url: "lpm://pair?p=8765&c=AB12-CD34&h=10.0.0.2&f=ab",
      svg: "<svg></svg>",
      host: "10.0.0.2",
      hosts: ["10.0.0.2"],
      port: 8765,
    }),
  ),
}));

vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select(mocks),
}));
vi.mock("../../bridge/commands", () => ({
  PeerRemove: vi.fn(),
  PeerReconnect: vi.fn(() => Promise.resolve()),
  PeerWake: vi.fn(() => Promise.resolve()),
  PeerSetEnabled: vi.fn(() => Promise.resolve()),
  PeerSetAlias: mocks.setAlias,
  PeerRemotePair: mocks.remotePair,
  PeerInvoke: vi.fn(() => Promise.resolve({ devices: [], hasPendingCode: true })),
  PeerUpdateMac: mocks.updateMac,
  PeerCancelMacUpdate: vi.fn(() => Promise.resolve(true)),
  GetVersion: vi.fn(() => Promise.resolve("1.43.0")),
}));

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../peer/route", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../peer/route")>()),
  hasPeerListing: mocks.hasPeerListing,
}));

import { SidebarPeerSection } from "./SidebarPeerSection";
import { useMacUpdates } from "../store/macUpdates";
import * as commands from "../../bridge/commands";

const LIVE: PeerStatus = { tone: "live", text: "Connected", short: "Connected", detail: "" };
const OFF: PeerStatus = {
  tone: "off",
  text: "Paused · its projects don't show here",
  short: "Paused",
  detail: "",
};
const UNREACHABLE: PeerStatus = {
  tone: "error",
  text: "Not responding — it may be asleep or on another network",
  short: "Not responding",
  detail: "Operation timed out (os error 60)",
};

const buttonNamed = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);

function project(name: string, running = false): ProjectInfo {
  return {
    name,
    session: name,
    root: `/@peer-aabbccdd/Users/dev/${name}`,
    label: name,
    running,
    services: [],
    allServices: [],
    actions: [],
    profiles: [],
    activeProfile: "",
    statusEntries: [],
  } as unknown as ProjectInfo;
}

let container: HTMLElement;
let root: Root;

function render(props: Record<string, unknown> = {}) {
  act(() => {
    root.render(
      <SidebarPeerSection
        slug="aabbccdd"
        alias="GURGENS-MACBOOK-PRO"
        host="100.84.12.3"
        connected
        linuxHost={false}
        status={LIVE}
        version="1.43.0"
        selfUpdate
        projects={[project("glimpse2", true)]}
        strays={[]}
        selected={null}
        {...(props as object)}
      >
        <div data-testid="rows">glimpse2 row</div>
      </SidebarPeerSection>,
    );
  });
  return container.querySelector("button") as HTMLButtonElement;
}

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useMacUpdates.setState({}, true);
});

describe("SidebarPeerSection rows", () => {
  it("shows the rows it is handed only while open", () => {
    const header = render();
    expect(container.querySelector("[data-testid=rows]")).toBeTruthy();

    act(() => {
      header.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector("[data-testid=rows]")).toBeNull();
    expect(header.textContent).toContain("1");
  });
});

describe("SidebarPeerSection empty", () => {
  it("says a connected server has no projects yet, and adds the first one there", () => {
    mocks.hasPeerListing.mockReturnValue(true);
    render({ alias: "dev-server", linuxHost: true, projects: [] });

    expect(container.textContent).toContain("No projects on dev-server yet.");
    const add = [...container.querySelectorAll("button")].find((b) => b.textContent === "Add a project")!;
    act(() => add.click());
    expect(mocks.addProjectForPeer).toHaveBeenCalledWith("aabbccdd", "dev-server");
  });

  it("waits for the server's first answer before calling it empty", () => {
    mocks.hasPeerListing.mockReturnValue(false);
    render({ alias: "dev-server", linuxHost: true, projects: [] });

    expect(container.textContent).not.toContain("No projects");
  });

  it("says nothing about an away server or one with projects", () => {
    mocks.hasPeerListing.mockReturnValue(true);
    render({ alias: "dev-server", linuxHost: true, projects: [], connected: false, status: OFF });
    expect(container.textContent).not.toContain("No projects");

    render({ alias: "dev-server", linuxHost: true });
    expect(container.textContent).not.toContain("No projects");
  });
});

describe("SidebarPeerSection header", () => {
  it("names the machine without a suffix, and never uppercases it", () => {
    const header = render();
    expect(header.textContent).toContain("GURGENS");
    expect(header.textContent).not.toContain("remote");
    expect(header.className).not.toContain("uppercase");
  });

  it("mutes only the sacrificial half of a hostname, and never twice-colours a span", () => {
    render();
    const spans = [...container.querySelectorAll("span")];
    const muted = spans.filter((s) => s.className.includes("text-[var(--text-muted)]"));
    // The tail is the half that fades; if it also carried the head's tone, the
    // stylesheet's order would decide the colour instead of this class.
    const tail = muted.find((s) => s.textContent === "-MACBOOK-PRO");
    expect(tail).toBeTruthy();
    expect(tail?.className).not.toContain("text-[var(--text-primary)]");
    expect(tail?.className).not.toContain("text-[var(--text-secondary)]");
  });

  it("keeps an address's last octet inelastic and lets its prefix give way", () => {
    render({ alias: "85.9.204.194", linuxHost: true });
    const spans = [...container.querySelectorAll("span")];
    const octet = spans.find((s) => s.textContent === "194");
    expect(octet?.className).toContain("flex-none");
    const prefix = spans.find((s) => s.textContent === "85.9.204.");
    expect(prefix?.className).toContain("min-w-0");
    expect(prefix?.className).not.toContain("flex-none");
  });

  it("lets a separator-less name shrink, so the row count is never pushed out", () => {
    render({ alias: "workstation" });
    const name = [...container.querySelectorAll("span")].find(
      (s) => s.textContent === "workstation",
    );
    expect(name?.className).toContain("min-w-0");
    expect(name?.className).not.toContain("flex-none");
  });

  it("says a machine paused here is paused, and what is still runnable here", () => {
    const header = render({
      connected: false,
      status: OFF,
      projects: [],
      strays: [
        { project: project("kb"), label: "kb", follow: {} },
        { project: project("notes"), label: "notes", follow: {} },
      ],
    });
    expect(header.textContent).toContain("Paused");
    expect(header.textContent).toContain("2 copies here");
  });

  it("counts one copy as a copy", () => {
    const header = render({
      connected: false,
      status: OFF,
      projects: [],
      strays: [{ project: project("kb"), label: "kb", follow: {} }],
    });
    expect(header.textContent).toContain("1 copy here");
  });

  it("says what went wrong with the machine while the section is open", () => {
    const header = render({
      connected: false,
      status: UNREACHABLE,
      projects: [],
      strays: [{ project: project("kb"), label: "kb", follow: {} }],
    });
    expect(header.textContent).toContain("Not responding");
  });

  it("drops the failure line when folded, leaving the count the plate's tint stands behind", () => {
    localStorage.setItem("lpm-peer-sections-collapsed", JSON.stringify({ aabbccdd: true }));
    const header = render({
      connected: false,
      status: UNREACHABLE,
      projects: [],
      strays: [{ project: project("kb"), label: "kb", follow: {} }],
    });
    expect(header.textContent).not.toContain("Not responding");
    expect(buttonNamed("Reconnect")).toBeUndefined();
    expect(header.textContent).toContain("1");
    expect(container.querySelector(".text-\\[var\\(--accent-red-text\\)\\]")).toBeTruthy();
  });

  it("stays plain while expanded, since the selected row speaks for itself", () => {
    expect(render({ selected: "glimpse2" }).className).not.toContain("bg-[var(--bg-active)]");
  });

  it("wears the active background when folded over the open project", () => {
    localStorage.setItem("lpm-peer-sections-collapsed", JSON.stringify({ aabbccdd: true }));
    expect(render({ selected: "glimpse2" }).className).toContain("bg-[var(--bg-active)]");
  });

  it("renames the machine from its own menu, without touching the address", () => {
    render();
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const rename = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Rename",
    );
    expect(rename).toBeTruthy();
    act(() => rename!.click());
    const input = document.querySelector("input") as HTMLInputElement;
    // Pre-filled with the name on screen, so a tweak doesn't mean retyping it.
    expect(input.value).toBe("GURGENS-MACBOOK-PRO");
    const form = input.closest("form") as HTMLFormElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "Studio",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(mocks.setAlias).toHaveBeenCalledWith("aabbccdd", "Studio");
  });

  it("stays plain when folded over a project that is not the open one", () => {
    localStorage.setItem("lpm-peer-sections-collapsed", JSON.stringify({ aabbccdd: true }));
    expect(render({ selected: "something-else" }).className).not.toContain("bg-[var(--bg-active)]");
  });

  it("pairs a phone from its own menu, showing that machine's QR", async () => {
    render();
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const pair = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Pair a phone…",
    );
    expect(pair).toBeTruthy();
    await act(async () => pair!.click());
    // The host mints the code — its addresses and certificate are the ones the
    // phone must reach — so the QR and code shown are what IT handed back.
    expect(mocks.remotePair).toHaveBeenCalledWith("aabbccdd");
    expect(document.body.textContent).toContain("Pair a device with GURGENS-MACBOOK-PRO");
    // Its code only works on that machine's network, so it waits for consent.
    expect(document.body.textContent).not.toContain("AB12-CD34");
    const local = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Pair for this network only",
    );
    await act(async () => local!.click());
    expect(document.body.textContent).toContain("AB12-CD34");
  });

  function disconnectDialogText(props: Record<string, unknown>): string {
    render(props);
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const disconnect = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Disconnect…",
    );
    act(() => disconnect!.click());
    return document.body.textContent ?? "";
  }

  it("asks to disconnect a Mac, a computer or a server by what it is", () => {
    expect(disconnectDialogText({})).toContain("Disconnect Mac");
    expect(disconnectDialogText({ noun: "computer" })).toContain("Disconnect computer");
    expect(disconnectDialogText({ linuxHost: true, noun: "server" })).toContain("Disconnect server");
  });

  it("says what disconnecting does, and that it can still open this one", () => {
    const text = disconnectDialogText({ keepsAccess: true });
    expect(text).toContain("Its projects will no longer appear here");
    expect(text).toContain("Anything running on it keeps running.");
    expect(text).toContain("It can still open");
    expect(buttonNamed("Disconnect")).toBeTruthy();
    expect(buttonNamed("Remove")).toBeUndefined();
  });

  it("opens the machine's own settings from its menu", async () => {
    render();
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const settings = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Settings on GURGENS-MACBOOK-PRO…",
    );
    expect(settings).toBeTruthy();
    act(() => settings!.click());
    expect(mocks.openMachineSettings).toHaveBeenCalledWith("aabbccdd");
  });

  it("offers its settings only while the machine is reachable", () => {
    render({ connected: false, status: OFF });
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const settings = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.trim().startsWith("Settings on"),
    );
    expect(settings).toBeUndefined();
  });

  it("offers phone pairing only while the machine is reachable", () => {
    render({ connected: false, status: OFF });
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    const pair = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Pair a phone…",
    );
    expect(pair).toBeUndefined();
  });
});

describe("SidebarPeerSection state", () => {
  const away = { connected: false, projects: [] as ProjectInfo[] };

  it("puts the one button that helps after the short reason, with the whole one behind it", () => {
    const header = render({ ...away, status: UNREACHABLE });
    expect(header.querySelector(`[title="${UNREACHABLE.text}"]`)?.textContent).toContain("Not responding");
    expect(buttonNamed("Reconnect")?.getAttribute("aria-label")).toBe("Reconnect GURGENS-MACBOOK-PRO");
    act(() => buttonNamed("Reconnect")!.click());
    expect(commands.PeerReconnect).toHaveBeenCalledWith("aabbccdd");
  });

  it("wakes one lpm can wake, which reconnects it too", () => {
    render({ ...away, status: { ...UNREACHABLE, wake: "offer" } });
    expect(buttonNamed("Reconnect")).toBeUndefined();
    act(() => buttonNamed("Wake")!.click());
    expect(commands.PeerWake).toHaveBeenCalledWith("aabbccdd");
  });

  it("offers nothing while it is waking", () => {
    render({ ...away, status: { tone: "pending", text: "Waking it…", short: "Waking it…", detail: "", wake: "waking" } });
    expect(buttonNamed("Wake")).toBeUndefined();
    expect(buttonNamed("Reconnect")).toBeUndefined();
  });

  it("resumes one paused here", () => {
    render({ ...away, status: OFF });
    act(() => buttonNamed("Resume")!.click());
    expect(commands.PeerSetEnabled).toHaveBeenCalledWith("aabbccdd", true);
  });

  it("asks to pair again once it no longer accepts this one", () => {
    const revoked: PeerStatus = {
      tone: "error",
      text: "No longer authorized — pair again",
      short: "No longer authorized",
      detail: "unauthorized",
    };
    render({ ...away, status: revoked });
    expect(buttonNamed("Pair again")).toBeTruthy();
    expect(buttonNamed("Reconnect")).toBeUndefined();
  });

  it("only leads to the warning when a server's identity changed, never past it", () => {
    render({
      ...away,
      linuxHost: true,
      noun: "server",
      status: {
        tone: "error",
        text: "Not connected: this server's identity changed",
        short: "Identity changed",
        detail: "",
        identity: { kind: "changed", command: null },
      },
    });
    expect(container.textContent).toContain("Identity changed");
    expect(buttonNamed("Connection settings")).toBeTruthy();
    expect(buttonNamed("Reconnect")).toBeUndefined();
    expect(buttonNamed("Wake")).toBeUndefined();
    const more = container.querySelector('[aria-label="Options for GURGENS-MACBOOK-PRO"]') as HTMLButtonElement;
    act(() => more.click());
    expect(buttonNamed("Reconnect")).toBeUndefined();
  });

  it("never counts what it listed last", () => {
    localStorage.setItem("lpm-peer-sections-collapsed", JSON.stringify({ aabbccdd: true }));
    const listed = [{ name: "peer-aabbccdd-web", root: "/@peer-aabbccdd/web" }];
    const header = render({ ...away, status: UNREACHABLE, away: listed, selected: "peer-aabbccdd-web" });
    expect(header.textContent).not.toMatch(/\d/);
    expect(header.className).toContain("bg-[var(--bg-active)]");
  });
});

describe("SidebarPeerSection update", () => {
  it("offers the release this Mac runs to a machine that is behind, and starts it in one click", async () => {
    render({ version: "1.42.0" });
    await act(async () => {});
    expect(container.textContent).toContain("lpm 1.42.0 ·");

    act(() => buttonNamed("Update to 1.43.0")!.click());
    expect(mocks.updateMac).toHaveBeenCalledWith("aabbccdd");
    expect(container.textContent).toContain("Updating to 1.43.0 ·");
    expect(buttonNamed("Cancel")).toBeTruthy();
  });

  it("offers the update from the machine's menu too", async () => {
    render({ version: "1.42.0" });
    await act(async () => {});
    const more = container.querySelector(
      '[aria-label="Options for GURGENS-MACBOOK-PRO"]',
    ) as HTMLButtonElement;
    act(() => more.click());
    expect(buttonNamed("Update to 1.43.0")).toBeTruthy();
  });

  it("offers nothing to a machine whose lpm can't be updated from here", async () => {
    render({ version: "1.42.0", selfUpdate: false });
    await act(async () => {});
    expect(container.textContent).not.toContain("Update to");
  });

  it("offers nothing to a machine already on this release", async () => {
    render();
    await act(async () => {});
    expect(container.textContent).not.toContain("Update to");
  });
});
