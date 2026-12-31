// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import type { View } from "./app";
import { useSettingsReturn, useTrackSettingsReturn } from "./settingsReturn";

function Track({ view }: { view: View }) {
  useTrackSettingsReturn(view);
  return null;
}

it("remembers where Settings was opened from while one of its pages is visited", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement("div"));
  const show = (view: View) => act(() => root.render(<Track view={view} />));
  const now = () => useSettingsReturn.getState();
  show("stats");
  show("settings");
  useSettingsReturn.setState({ visiting: "disk" });
  show("disk");
  expect(now()).toEqual({ from: "stats", visiting: "disk" });
  show("settings");
  expect(now()).toEqual({ from: "stats", visiting: null });
  show("disk");
  expect(now()).toEqual({ from: "disk", visiting: null });
  act(() => root.unmount());
});
