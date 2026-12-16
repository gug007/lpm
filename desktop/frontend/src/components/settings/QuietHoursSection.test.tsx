// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { SettingsMachine } from "../../settingsMachine";
import { settingsFromFile, type Settings } from "../../store/settings";
import type { MachineCommands } from "./machineCommands";
import { QuietHoursSection } from "./QuietHoursSection";
import { SettingsTargetContext } from "./settingsTarget";

const LOCAL: SettingsMachine = { kind: "local" };
const peer = (attended: boolean): SettingsMachine => ({
  kind: "peer",
  slug: "aabbccdd",
  name: "Studio",
  attended,
  mac: attended,
  version: "0.8.0",
});

let container: HTMLElement;
let root: Root;
let update: Mock<(patch: Partial<Settings>) => Promise<void>>;

async function render(machine: SettingsMachine, stored: Record<string, unknown> = {}) {
  await act(async () => {
    root.render(
      <SettingsTargetContext.Provider
        value={{ machine, settings: settingsFromFile(stored), update, commands: {} as MachineCommands }}
      >
        <QuietHoursSection />
      </SettingsTargetContext.Provider>,
    );
  });
}

const toggle = () => container.querySelector<HTMLButtonElement>('[role="switch"]');
const time = (label: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);

function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const leave = (input: HTMLInputElement) =>
  act(() => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  update = vi.fn(() => Promise.resolve());
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("QuietHoursSection", () => {
  it("starts off, with no times to set", async () => {
    await render(LOCAL);
    expect(toggle()?.getAttribute("aria-checked")).toBe("false");
    expect(time("Quiet from")).toBeNull();
  });

  it("turns on overnight hours", async () => {
    await render(LOCAL);
    act(() => toggle()!.click());
    expect(update).toHaveBeenCalledWith({ quietHours: { on: true, from: "22:00", to: "08:00" } });
  });

  it("keeps the times when turned off", async () => {
    await render(LOCAL, { quietHours: { on: true, from: "21:30", to: "07:00" } });
    act(() => toggle()!.click());
    expect(update).toHaveBeenCalledWith({ quietHours: { on: false, from: "21:30", to: "07:00" } });
  });

  it("takes a time once the field is left, not while it's typed", async () => {
    await render(LOCAL, { quietHours: { on: true, from: "22:00", to: "08:00" } });
    const from = time("Quiet from")!;
    type(from, "02:00");
    type(from, "21:00");
    expect(update).not.toHaveBeenCalled();
    leave(from);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ quietHours: { on: true, from: "21:00", to: "08:00" } });
  });

  it("puts a cleared time back", async () => {
    await render(LOCAL, { quietHours: { on: true, from: "22:00", to: "08:00" } });
    const to = time("Quiet until")!;
    type(to, "");
    leave(to);
    expect(update).not.toHaveBeenCalled();
    expect(to.value).toBe("08:00");
  });

  it("says when the times leave nothing quiet", async () => {
    await render(LOCAL, { quietHours: { on: true, from: "08:00", to: "08:00" } });
    expect(container.textContent).toContain("Pick two different times");
  });

  it("is offered for a computer someone sits at, not for a server", async () => {
    await render(peer(true));
    expect(toggle()).not.toBeNull();
    await render(peer(false));
    expect(container.textContent).toBe("");
  });
});
