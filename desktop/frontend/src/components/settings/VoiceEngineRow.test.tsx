// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SettingsMachine } from "../../settingsMachine";
import { settingsFromFile } from "../../store/settings";
import type { MachineCommands } from "./machineCommands";
import { SettingsTargetContext } from "./settingsTarget";

const mocks = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("../../notifications/toast", () => ({ toast: { error: mocks.toastError } }));

import { kokoroEngine } from "./localVoices";
import { VoiceEngineRow } from "./VoiceEngineRow";

const THIS_MAC = { kind: "local" } as SettingsMachine;

let container: HTMLElement;
let root: Root;

function engine(install: () => Promise<void>) {
  return {
    kokoroInstalled: vi.fn(() => Promise.resolve(false)),
    installKokoro: vi.fn(install),
    uninstallKokoro: vi.fn(() => Promise.resolve()),
  };
}

async function show(commands: ReturnType<typeof engine>) {
  root = createRoot(container);
  await act(async () => {
    root.render(
      <SettingsTargetContext.Provider
        value={{
          machine: THIS_MAC,
          settings: settingsFromFile({}),
          update: () => Promise.resolve(),
          commands: commands as unknown as MachineCommands,
        }}
      >
        <VoiceEngineRow id="tts.kokoro" label="Kokoro Engine" engine={kokoroEngine} />
      </SettingsTargetContext.Provider>,
    );
  });
}

const hide = () => act(() => root.unmount());
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === label);
const click = (label: string) => act(async () => button(label)!.click());

beforeEach(() => {
  mocks.toastError.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  hide();
  container.remove();
});

describe("VoiceEngineRow", () => {
  it("goes on installing when shown again, without offering a second install", async () => {
    let finish = () => {};
    const commands = engine(() => new Promise<void>((done) => (finish = done)));
    await show(commands);
    await click("Install");
    expect(container.textContent).toContain("Installing…");

    hide();
    await show(commands);
    expect(container.textContent).toContain("Installing…");
    expect(button("Install")).toBeUndefined();
    expect(commands.installKokoro).toHaveBeenCalledTimes(1);
    expect(commands.kokoroInstalled).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(button("Uninstall")).toBeDefined();
  });

  it("notices an install made in another window, and never shows its last percent", async () => {
    const commands = engine(() => new Promise<void>(() => {}));
    await show(commands);
    kokoroEngine.useEngine.setState({ progress: { percent: 99, unpacking: false } });
    commands.kokoroInstalled.mockResolvedValue(true);
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(button("Uninstall")).toBeDefined();
    commands.kokoroInstalled.mockResolvedValue(false);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await click("Install");
    expect(container.textContent).toContain("Installing…");
  });

  it("says why an install failed and offers it again", async () => {
    const commands = engine(() => Promise.reject("pip install failed: exit status: 2"));
    await show(commands);
    await click("Install");
    expect(mocks.toastError).toHaveBeenCalledWith("Install failed: pip install failed: exit status: 2");
    expect(button("Install")).toBeDefined();
  });
});
