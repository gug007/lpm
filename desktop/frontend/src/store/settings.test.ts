import { describe, expect, it } from "vitest";
import { settingsFromFile } from "./settings";

describe("settingsFromFile", () => {
  it("keeps the per-event notification choices and the typing hold", () => {
    const channels = { agentDone: { inApp: true, banner: false } };
    expect(settingsFromFile({ notificationChannels: channels, holdToastsWhileTyping: false })).toMatchObject({
      notificationChannels: channels,
      holdToastsWhileTyping: false,
    });
  });

  it("holds toasts while typing unless told not to", () => {
    expect(settingsFromFile({}).holdToastsWhileTyping).toBe(true);
  });

  it("keeps quiet hours, with the usual times for ones it can't read", () => {
    const quietHours = { on: true, from: "21:30", to: "07:00" };
    expect(settingsFromFile({ quietHours }).quietHours).toEqual(quietHours);
    expect(settingsFromFile({ quietHours: { on: "yes", from: "9pm", to: "24:00" } }).quietHours).toEqual({
      on: false,
      from: "22:00",
      to: "08:00",
    });
    expect(settingsFromFile({}).quietHours).toBeUndefined();
  });
});
