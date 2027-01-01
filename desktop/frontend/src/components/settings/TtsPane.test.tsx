// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SettingsMachine } from "../../settingsMachine";
import { settingsFromFile, type Settings } from "../../store/settings";
import type { MachineCommands } from "./machineCommands";
import { SettingsTargetContext } from "./settingsTarget";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { TtsPane } from "./TtsPane";

const VOICES = [
  { id: "Everly", name: "Everly", note: "American female", language: null },
  { id: "Hugh", name: "Hugh", note: "British male", language: null },
];
const STUDIO = { kind: "peer", slug: "s", name: "Studio", attended: true, mac: true, version: "" } as SettingsMachine;

let host: HTMLDivElement;
let root: Root;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);

async function show(voices: () => Promise<typeof VOICES>, settings: Partial<Settings> = {}, machine = STUDIO) {
  const install = vi.fn(async () => {});
  const update = vi.fn(async () => {});
  const commands = {
    kokoroInstalled: async () => true,
    phononInstalled: async () => false,
    installPhonon: install,
    speech: { voices, sample: async () => "" },
  } as unknown as MachineCommands;
  await act(async () =>
    root.render(
      <SettingsTargetContext.Provider
        value={{ machine, settings: settingsFromFile({ ttsEnabled: true, ttsEngine: "phonon", ...settings }), update, commands }}
      >
        <TtsPane />
      </SettingsTargetContext.Provider>,
    ),
  );
  return { install, update };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("starts on Everly, says what installing downloads, and installs", async () => {
  const { install } = await show(async () => VOICES);
  expect(host.textContent).toContain("Everly");
  expect(host.textContent).toContain("Not installed · 72 MB download");
  await act(async () => button("Install")!.click());
  expect(install).toHaveBeenCalledOnce();
  expect(host.textContent).toContain("Installed");
});

it("shows the voice that's saved", async () => {
  await show(async () => VOICES, { ttsPhononVoice: "Hugh" });
  expect(host.textContent).toContain("Hugh");
});

it("says which machine needs an update instead of offering Phonon there", async () => {
  const { update } = await show(async () => Promise.reject("no voice model called phonon"), { ttsEngine: "kokoro" });
  expect(button("Phonon")!.disabled).toBe(true);
  await act(async () => button("Phonon")!.click());
  expect(update).not.toHaveBeenCalled();
  await show(async () => VOICES, { ttsEngine: "kokoro" });
  expect(button("Phonon")!.disabled).toBe(false);
});

it("keeps every row in its place when the free voice changes", async () => {
  const rows = () => [...host.querySelectorAll("[data-settings-row]")].map((row) => row.getAttribute("data-settings-row"));
  await show(async () => VOICES);
  const phonon = rows();
  await show(async () => VOICES, { ttsEngine: "kokoro" });
  expect(phonon.map((id) => id!.replace("phonon", "kokoro"))).toEqual(rows());
});
