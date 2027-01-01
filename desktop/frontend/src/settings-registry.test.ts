import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildSearchEntries,
  matchSettings,
  ROWS,
  rowParent,
  SOUND_EVENTS,
  visibleNavGroups,
  type SettingsSearchEntry,
} from "./settings-registry";
import type { PeerMachine } from "./settingsMachine";
import { NOTIFICATION_EVENTS, offersChannel } from "./notifications/channels";

const withTTS = buildSearchEntries({ experimentalTTS: true });
const withoutTTS = buildSearchEntries({ experimentalTTS: false });

function ids(entries: SettingsSearchEntry[]): string[] {
  return entries.map((e) => e.id);
}

describe("buildSearchEntries", () => {
  it("omits Text to Speech rows when experimentalTTS is off", () => {
    expect(ids(withoutTTS)).not.toContain("tts.enable");
    expect(ids(withTTS)).toContain("tts.enable");
  });

  it("finds the terminal's history by what others call it", () => {
    expect(ids(matchSettings(withTTS, "scrollback"))[0]).toBe("terminal.history");
  });

  it("finds the ways to add a computer or a server by what they are for", () => {
    for (const query of ["invite", "code invite", "add a"])
      expect(ids(matchSettings(withTTS, query)), query).toContain("connections.addMac");
    for (const query of ["ssh", "ssh server", "vps"])
      expect(ids(matchSettings(withTTS, query)), query).toContain("connections.addLinuxHost");
  });

  it("finds who narrates videos, on any computer lpm runs on", () => {
    for (const mac of [true, false])
      for (const query of ["video", "narrator", "voice", "explaincast"])
        expect(ids(matchSettings(buildSearchEntries({ experimentalTTS: false, mac }), query)), query).toContain("generate.videoAnswers");
  });

  it("omits rows backed by macOS-only features elsewhere", () => {
    const pc = ids(buildSearchEntries({ experimentalTTS: true, mac: false }));
    expect(pc).not.toContain("ai.voiceToText");
    expect(pc).toContain("general.removeApp");
    expect(pc).toContain("general.updates");
    expect(ids(withTTS)).toEqual(expect.arrayContaining(["general.removeApp", "ai.voiceToText"]));
  });

  it("indexes dynamic shortcut and sound rows from their source arrays", () => {
    expect(ids(withTTS)).toEqual(
      expect.arrayContaining([
        "shortcut.renameProject",
        "shortcut.tabSwitchNext",
        "sound.done",
      ]),
    );
  });
});

describe("the sounds", () => {
  it("are called what their alerts are, in the table's order", () => {
    const heard = NOTIFICATION_EVENTS.filter((e) => offersChannel(e.id, "sound"));
    expect(SOUND_EVENTS.map((s) => s.label)).toEqual(heard.map((e) => e.label));
  });

  it("are still found by their old names", () => {
    expect(ids(matchSettings(withTTS, "needs approval sound"))[0]).toBe("sound.waiting");
    expect(ids(matchSettings(withTTS, "finished sound"))[0]).toBe("sound.done");
  });

  it("lead to the table that turned them off while they're hidden", () => {
    expect(rowParent("sound.waiting")).toBe("notifications.channels");
    expect(rowParent("general.theme")).toBeUndefined();
  });
});

describe("a row's parent", () => {
  it("is another row of the same page, with no way round in a circle", () => {
    const rows: Record<string, { tab: string; parent?: string }> = ROWS;
    for (const [id, row] of Object.entries(rows)) {
      const seen = new Set([id]);
      for (let at = row.parent; at; at = rows[at].parent) {
        expect(rows[at]?.tab, `${id} → ${at}`).toBe(row.tab);
        expect(seen.has(at), `${id} comes back to ${at}`).toBe(false);
        seen.add(at);
      }
    }
  });
});

describe("matchSettings", () => {
  it("returns nothing for an empty query", () => {
    expect(matchSettings(withTTS, "")).toEqual([]);
    expect(matchSettings(withTTS, "   ")).toEqual([]);
  });

  it("ranks a label match above a description/keyword match", () => {
    const results = matchSettings(withTTS, "theme");
    const themeLabels = results.filter((r) => r.label.toLowerCase() === "theme");
    expect(themeLabels.length).toBeGreaterThanOrEqual(2);
    // The two "Theme" rows (general + terminal) must come before any entry that
    // only matches "theme" via its description.
    expect(results[0].label).toBe("Theme");
    expect(results[1].label).toBe("Theme");
  });

  it("finds the list that holds the turn order, and the switch that brings it", () => {
    expect(ids(matchSettings(withTTS, "turn order")).slice(0, 2)).toEqual(["ai.accounts", "ai.accountSwitching"]);
    expect(ids(matchSettings(withTTS, "before switching"))[0]).toBe("ai.accountSwitching");
  });

  it("finds the add account rows by their own name and by words people try", () => {
    expect(ids(matchSettings(withTTS, "add account")).slice(0, 2)).toEqual(["ai.addClaudeAccount", "ai.addCodexAccount"]);
    for (const query of ["second login", "new account", "another account"]) {
      expect(ids(matchSettings(withTTS, query)), query).toEqual(
        expect.arrayContaining(["ai.addClaudeAccount", "ai.addCodexAccount"]),
      );
    }
  });

  it("matches on keywords that are absent from the label and description", () => {
    const results = matchSettings(withTTS, "upgrade");
    expect(ids(results)).toContain("general.updates");
  });

  it("matches rows via their tab title", () => {
    const results = matchSettings(withTTS, "general");
    expect(ids(results)).toContain("general.theme");
  });

  it("is case-insensitive", () => {
    expect(ids(matchSettings(withTTS, "TEMPLATES"))).toContain("templates.list");
    expect(ids(matchSettings(withTTS, "templates"))).toContain("templates.list");
  });

  it("finds keep awake in both the Phone and Connections panes", () => {
    expect(ids(matchSettings(withTTS, "caffeinate"))).toEqual(
      expect.arrayContaining(["mobile.keepAwake", "connections.keepAwake"]),
    );
  });

  it("finds a row from words in any order and any field", () => {
    const results = ids(matchSettings(withTTS, "awake battery"));
    expect(results[0]).toBe("general.keepAwakeBattery");
    expect(ids(matchSettings(withTTS, "battery awake"))[0]).toBe("general.keepAwakeBattery");
  });

  it("needs every word to match", () => {
    expect(ids(matchSettings(withTTS, "awake zzzqx"))).toEqual([]);
  });

  it("still finds a phrase the whole query matched before", () => {
    expect(ids(matchSettings(withTTS, "keep awake"))).toEqual(
      expect.arrayContaining(["general.keepAwakeBattery", "general.keepAwakeTail"]),
    );
    expect(ids(matchSettings(withTTS, "keep awake"))[0]).toBe("general.keepAwake");
  });

  it("ranks a label that is the word above one that only holds it", () => {
    const results = matchSettings(withTTS, "theme");
    const firstPartial = results.findIndex((r) => r.label.toLowerCase() !== "theme" && r.label.toLowerCase().includes("theme"));
    const lastExact = results.map((r) => r.label.toLowerCase()).lastIndexOf("theme");
    if (firstPartial !== -1) expect(lastExact).toBeLessThan(firstPartial);
  });

  it("excludes filtered-out entries from results", () => {
    expect(ids(matchSettings(withoutTTS, "kokoro"))).not.toContain("tts.enable");
    expect(ids(matchSettings(withTTS, "kokoro"))).toContain("tts.enable");
  });
});

const studio: PeerMachine = {
  kind: "peer",
  slug: "aabbccdd",
  name: "Studio",
  attended: true,
  mac: true,
  version: "0.7.20",
};
const server: PeerMachine = { ...studio, name: "build-box", attended: false, mac: false };

function tabs(machine?: PeerMachine, experimentalTTS = false): string[] {
  return visibleNavGroups({ experimentalTTS }, machine).flatMap((group) =>
    group.items.map((item) => (item.kind === "tab" ? item.tab : item.view)),
  );
}

describe("a connected machine's settings", () => {
  it("lists every page on this machine", () => {
    expect(tabs()).toEqual([
      "general",
      "notifications",
      "mail",
      "terminal",
      "shortcuts",
      "agents",
      "accounts",
      "generate",
      "git",
      "templates",
      "backup",
      "global-config",
      "mobile",
      "connections",
    ]);
  });

  it("lists only the pages with something to change on a Mac someone uses", () => {
    expect(tabs(studio)).toEqual([
      "general",
      "notifications",
      "mail",
      "terminal",
      "shortcuts",
      "agents",
      "accounts",
      "generate",
      "git",
      "templates",
      "global-config",
      "mobile",
    ]);
    expect(tabs(studio, true)).toContain("tts");
  });

  it("lists only what a machine nobody sits at runs by", () => {
    expect(tabs(server, true)).toEqual([
      "general",
      "notifications",
      "mail",
      "agents",
      "accounts",
      "generate",
      "git",
      "templates",
      "global-config",
      "mobile",
    ]);
  });

  it("searches only the rows the machine has", () => {
    const onStudio = ids(buildSearchEntries({ experimentalTTS: true, mac: true, machine: studio }));
    expect(onStudio).toEqual(
      expect.arrayContaining(["general.theme", "general.autoPull", "terminal.fontSize", "shortcut.renameProject", "sound.done"]),
    );
    expect(onStudio).not.toContain("general.removeApp");
    expect(onStudio).not.toContain("backup.export");
    expect(onStudio).toContain("mobile.keepAwake");
    expect(onStudio).not.toContain("connections.keepAwake");
    expect(onStudio).toContain("tts.key");
    expect(onStudio).toContain("global-config");
    expect(onStudio).not.toContain("usage");

    const onServer = ids(buildSearchEntries({ experimentalTTS: true, mac: true, machine: server }));
    expect(onServer).toEqual(
      expect.arrayContaining(["general.checkOrigin", "general.defaultDir", "ai.claudeHooks"]),
    );
    expect(onServer).not.toContain("general.theme");
    expect(onServer).not.toContain("terminal.fontSize");
    expect(onServer).not.toContain("shortcut.renameProject");
    expect(onServer).not.toContain("tts.key");
    expect(onServer).toContain("generate.geminiKey");
  });
});

describe("the machine a row names", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const on = async (platform: string) => {
    vi.stubGlobal("window", { __LPM_PLATFORM__: platform });
    vi.resetModules();
    return import("./settings-registry");
  };

  it.each([
    ["macos", "this Mac"],
    ["windows", "this computer"],
    ["linux", "this computer"],
  ])("is this one in its own words on %s", async (platform, words) => {
    const registry = await on(platform);
    const text = (id: keyof typeof ROWS) => registry.rowProps(id);
    expect(text("general.theme").description).toBe(`System follows ${words}'s light or dark mode`);
    expect(text("mobile.keepAwake").label).toBe(`Keep ${words} awake`);
    expect(text("tts.engine").description).toBe("Kokoro or Phonon on this computer, or OpenAI's or Google's voices");
    expect(text("tts.key").description).toBe(
      platform === "macos"
        ? "The key the cloud voice bills, in the macOS Keychain"
        : "The key the cloud voice bills, stored on this computer",
    );
    const theme = registry
      .buildSearchEntries({ experimentalTTS: true })
      .find((e) => e.kind === "row" && e.id === "general.theme");
    expect(theme?.description).toBe(`System follows ${words}'s light or dark mode`);
  });

  it.each(["macos", "windows", "linux"])("is the connected one in its search results on %s", async (platform) => {
    const registry = await on(platform);
    const pc: PeerMachine = { ...studio, name: "Dana's PC", mac: false };
    const entries = registry.buildSearchEntries({ experimentalTTS: true, machine: pc });
    for (const entry of entries) expect(`${entry.label} ${entry.description ?? ""}`).not.toMatch(/this (mac|computer)\b/i);
    expect(ids(registry.matchSettings(entries, "dana light mode"))).toContain("general.theme");
    expect(entries.find((e) => e.id === "mobile.keepAwake")?.label).toBe("Keep Dana's PC awake");
  });
});
