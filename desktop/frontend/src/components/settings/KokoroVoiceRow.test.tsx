// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SettingsMachine } from "../../settingsMachine";
import { settingsFromFile } from "../../store/settings";
import type { MachineCommands } from "./machineCommands";
import { SettingsTargetContext } from "./settingsTarget";

vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { KokoroVoiceRow } from "./KokoroVoiceRow";

let container: HTMLElement;
let root: Root;
const update = vi.fn(() => Promise.resolve());
const sample = vi.fn(() => new Promise<string>(() => {}));

async function show(installed: boolean, ttsVoice = "bm_george") {
  root = createRoot(container);
  await act(async () => {
    root.render(
      <SettingsTargetContext.Provider
        value={{
          machine: { kind: "local" } as SettingsMachine,
          settings: settingsFromFile({ ttsVoice }),
          update,
          commands: { kokoroInstalled: async () => installed, speech: { sample } } as unknown as MachineCommands,
        }}
      >
        <KokoroVoiceRow />
      </SettingsTargetContext.Provider>,
    );
  });
}

const labelled = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const press = (label: string) => act(async () => labelled(label)!.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("names the voice with its accent, and keeps its id in Settings", async () => {
  await show(true);
  expect(container.textContent).toContain("George");
  expect(container.textContent).toContain("British male");
  await press("Voice");
  const bella = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes("Bella"))!;
  expect(bella.textContent).toContain("American female");
  await act(async () => bella.click());
  expect(update).toHaveBeenCalledWith({ ttsVoice: "af_bella" });
});

it("speaks the picked voice, and stops on a second press", async () => {
  await show(true);
  await press("Hear George");
  expect(sample).toHaveBeenCalledWith("kokoro", "bm_george");
  await press("Stop");
  expect(labelled("Hear George")).not.toBeNull();
});

it("waits for Kokoro, and says so", async () => {
  await show(false);
  await press("Install Kokoro to hear it");
  expect(sample).not.toHaveBeenCalled();
});
