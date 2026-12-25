// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const peer = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, asked: [] as string[] }));
vi.mock("../../../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => {
      if (prop === "then") return undefined;
      if (prop !== "PeerSettingsGet") return vi.fn(() => Promise.resolve(null));
      return (slug: string) => {
        peer.asked.push(slug);
        return slug in peer.settings ? Promise.resolve(peer.settings[slug]) : Promise.reject(new Error("too old"));
      };
    },
  }));
vi.mock("../../../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn(() => () => {})),
  }));

import { useSettingsStore } from "../../../store/settings";
import type { JobHost } from "./useJobHost";
import { useJobDefaultAgent } from "./useJobDefaultAgent";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const choices = [
  { id: "me", label: "This Mac", connected: true },
  { id: "s", label: "Studio", slug: "studio", connected: true },
  { id: "o", label: "Old", slug: "old", connected: true },
  { id: "off", label: "Off", slug: "off", connected: false },
];
const machine = (host?: string) => ({ host, myId: "me", choices }) as unknown as JobHost;

let root: Root;
let shown: string | null;
function Probe({ host, machines, open = true }: { host?: string; machines: string[]; open?: boolean }) {
  shown = useJobDefaultAgent(open, machine(host), machines);
  return null;
}
const render = (props: Parameters<typeof Probe>[0]) => act(async () => root.render(<Probe {...props} />));

beforeEach(() => {
  peer.settings = { studio: { aiCli: "opencode" } };
  peer.asked = [];
  useSettingsStore.setState({ aiCli: undefined });
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("useJobDefaultAgent", () => {
  it("follows this computer's setting as it changes", async () => {
    await render({ machines: ["me"] });
    expect(shown).toBe("claude");
    act(() => useSettingsStore.setState({ aiCli: "codex" }));
    expect(shown).toBe("codex");
    expect(peer.asked).toEqual([]);
  });

  it("reads the connected computer the job runs on, again each time it opens", async () => {
    await render({ host: "studio", machines: ["s"] });
    expect(shown).toBe("opencode");
    peer.settings = { studio: {} };
    await render({ host: "studio", machines: ["s"], open: false });
    await render({ host: "studio", machines: ["s"] });
    expect(shown).toBe("claude");
  });

  it("goes by the computers picked, not the one it's saved on", async () => {
    await render({ machines: ["s", "any"] });
    expect(shown).toBe("opencode");
  });

  it("doesn't guess for one that can't say, is away, or disagrees", async () => {
    await render({ host: "old", machines: [] });
    expect(shown).toBeNull();
    await render({ machines: ["off"] });
    expect(shown).toBeNull();
    await render({ machines: ["me", "s"] });
    expect(shown).toBeNull();
  });
});
