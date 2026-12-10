// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeechModel } from "../../speech";
import { useSettingsStore, type Settings } from "../../store/settings";
import { SpeechModelTable } from "./SpeechModelTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const model = (id: string, label: string, family: SpeechModel["family"], centsPerMinute: number, extra = {}): SpeechModel => ({
  id,
  label,
  provider: "google",
  family,
  blurb: `${label} blurb`,
  centsPerMinute,
  retires: null,
  replacedBy: null,
  key: family === "Gemini" ? "gemini" : "google-cloud",
  keyLabel: family === "Gemini" ? "Gemini" : "Google Cloud",
  voices: [],
  defaultVoice: "",
  isDefault: false,
  ...extra,
});
const MODELS = [
  model("gemini-3.8-flash-tts", "Gemini 3.8 Flash TTS", "Gemini", 2.7, { isDefault: true }),
  model("google-wavenet", "WaveNet", "Google Cloud", 0.4),
  model("google-studio", "Studio", "Google Cloud", 14.4),
];

const update = vi.fn((partial: Partial<Settings>) => Promise.resolve(void useSettingsStore.setState(partial)));

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  update.mockClear();
  useSettingsStore.setState({
    speechPriceUnit: undefined,
    speechMonthEstimate: undefined,
    speechListenHours: undefined,
    update,
  });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const render = (value: SpeechModel, onChange = vi.fn()) => {
  act(() => root.render(<SpeechModelTable models={MODELS} value={value} onChange={onChange} />));
  return onChange;
};
const radios = () => [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
// Each row's price, then what a month costs when the estimate is on.
const prices = () =>
  [...host.querySelectorAll("tbody td:last-child")].map((td) =>
    [...td.querySelectorAll(".tabular-nums")].map((n) => n.textContent).join(" | "),
  );
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
const slide = (slider: HTMLInputElement, stop: number) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, String(stop));
  slider.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("SpeechModelTable", () => {
  it("shows every model grouped by its key, with the pick checked and the default recommended", () => {
    render(MODELS[1]);
    expect([...host.querySelectorAll('th[scope="rowgroup"]')].map((th) => th.textContent)).toEqual([
      "GeminiGemini API key",
      "Google CloudCloud API key",
    ]);
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(radios()[1].tabIndex).toBe(0);
    expect(host.querySelectorAll("tbody tr")[1].textContent).toContain("Recommended");
    expect(prices()).toEqual(["≈\u00a0$0.027", "≈\u00a0$0.004", "≈\u00a0$0.144"]);
  });

  it("picks a model by clicking anywhere on its row, or with the arrow keys", () => {
    const onChange = render(MODELS[1]);
    act(() => host.querySelectorAll("tbody tr")[4].dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onChange).toHaveBeenLastCalledWith(MODELS[2]);

    act(() => radios()[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })));
    expect(onChange).toHaveBeenLastCalledWith(MODELS[0]);
    expect(document.activeElement).toBe(radios()[0]);
  });

  it("adds what a month costs, saving the slider's hours once it's let go", async () => {
    render(MODELS[0]);
    await act(async () => button("Estimate a month").click());
    expect(update).toHaveBeenLastCalledWith({ speechMonthEstimate: true });
    const slider = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(document.activeElement).toBe(slider);
    expect(slider.getAttribute("aria-valuetext")).toBe("5 hours a month");
    expect(prices()).toEqual([
      "≈\u00a0$0.027 | ≈\u00a0$8.10 a month",
      "≈\u00a0$0.004 | ≈\u00a0$1.20 a month",
      "≈\u00a0$0.144 | ≈\u00a0$43.20 a month",
    ]);

    act(() => slide(slider, 7));
    expect(slider.getAttribute("aria-valuetext")).toBe("10 hours a month");
    expect(prices()[2]).toBe("≈\u00a0$0.144 | ≈\u00a0$86.40 a month");
    expect(update).toHaveBeenCalledTimes(1);

    await act(async () => slider.dispatchEvent(new Event("pointerup", { bubbles: true })));
    expect(update).toHaveBeenLastCalledWith({ speechListenHours: 10 });
    expect(update).toHaveBeenCalledTimes(2);
    expect(prices()[2]).toBe("≈\u00a0$0.144 | ≈\u00a0$86.40 a month");

    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Hide the monthly estimate"]')!.click());
    expect(update).toHaveBeenLastCalledWith({ speechMonthEstimate: false });
    expect(prices()[0]).toBe("≈\u00a0$0.027");
    expect(document.activeElement).toBe(button("Estimate a month"));
  });

  it("prices per hour when switched", () => {
    useSettingsStore.setState({ speechPriceUnit: "hour" });
    render(MODELS[0]);
    expect(host.querySelector("thead")?.textContent).toContain("Per hour");
    expect(prices()).toEqual(["≈\u00a0$1.62", "≈\u00a0$0.24", "≈\u00a0$8.64"]);
  });
});
