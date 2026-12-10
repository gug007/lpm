// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SpeechModel } from "../../speech";
import { useSettingsStore } from "../../store/settings";
import { SpeechModelPicker } from "./SpeechModelPicker";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const model = (id: string, label: string, centsPerMinute: number): SpeechModel => ({
  id,
  label,
  provider: "google",
  family: "Google Cloud",
  blurb: "",
  centsPerMinute,
  retires: null,
  replacedBy: null,
  key: "google-cloud",
  keyLabel: "Google Cloud",
  voices: [],
  defaultVoice: "",
  isDefault: false,
});
const MODELS = [model("google-wavenet", "WaveNet", 0.4), model("google-studio", "Studio", 14.4)];

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useSettingsStore.setState({
    speechPriceUnit: undefined,
    update: (partial) => Promise.resolve(void useSettingsStore.setState(partial)),
  });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const prices = () => [...document.querySelectorAll('[role="option"] .tabular-nums')].map((n) => n.textContent);

describe("SpeechModelPicker", () => {
  it("switches every price between a minute and an hour, keeping the list open", async () => {
    act(() => root.render(<SpeechModelPicker models={MODELS} value={MODELS[0]} onChange={() => {}} />));
    const trigger = host.querySelector("button")!;
    act(() => trigger.click());
    expect(prices()).toEqual(["≈\u00a0$0.004", "≈\u00a0$0.144"]);

    const hour = [...document.querySelectorAll("button")].find((b) => b.textContent === "Hour")!;
    expect(hour.getAttribute("aria-pressed")).toBe("false");
    expect(hour.closest('[role="listbox"]')).toBeNull();
    await act(async () => hour.click());

    expect(useSettingsStore.getState().speechPriceUnit).toBe("hour");
    expect(hour.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(prices()).toEqual(["≈\u00a0$0.24", "≈\u00a0$8.64"]);
  });
});
