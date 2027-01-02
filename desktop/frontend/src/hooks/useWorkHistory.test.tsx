// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../../bridge/commands", () => ({ WorkHistory: mocks.read }));

import { NO_HISTORY } from "../workHistory";
import { useWorkHistory, type WorkHistoryControls } from "./useWorkHistory";

let host: HTMLDivElement;
let root: Root;
let past: WorkHistoryControls;

function Reader({ project, open }: { project: string; open: boolean }) {
  past = useWorkHistory(project, open, 0);
  return null;
}
const show = (project: string, open = true) => act(async () => root.render(<Reader project={project} open={open} />));
const pick = (period: WorkHistoryControls["period"]) => act(async () => past.setPeriod(period));
const offered = () => past.periods.map((p) => p.label);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  mocks.read.mockReset().mockResolvedValue(NO_HISTORY);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("reads the period that is picked, all time included", async () => {
  await show("web");
  expect(offered()).toEqual(["Today", "Week", "Month", "All time"]);
  await pick("all");
  expect(mocks.read).toHaveBeenLastCalledWith("web", "all");
  expect(past.read?.period).toBe("all");
});

it("goes back to the month on a computer whose lpm doesn't know all time, and stops offering it there", async () => {
  const old = "invalid args `period` for command `work_history`: unknown variant `all`, expected one of `today`, `week`, `month`";
  mocks.read.mockImplementation((_project, period) => (period === "all" ? Promise.reject(old) : Promise.resolve(NO_HISTORY)));
  await show("peer-abcdef12-web");
  await pick("all");
  expect(past.period).toBe("month");
  expect(past.read?.period).toBe("month");
  expect(offered()).toEqual(["Today", "Week", "Month"]);
  await show("web");
  expect(offered()).toContain("All time");
});

it("offers it again once the menu is opened anew, as that lpm may have been updated", async () => {
  mocks.read.mockImplementation((_project, period) => (period === "all" ? Promise.reject("unknown variant `all`") : Promise.resolve(NO_HISTORY)));
  await show("peer-abcdef12-web");
  await pick("all");
  expect(offered()).not.toContain("All time");
  await show("peer-abcdef12-web", false);
  await show("peer-abcdef12-web");
  expect(offered()).toContain("All time");
});

it("keeps offering it after a read that failed for another reason", async () => {
  await show("peer-abcdef12-web");
  mocks.read.mockRejectedValue("peer not connected");
  await pick("all");
  expect(past.period).toBe("all");
  expect(past.read?.period).toBe("today");
  expect(offered()).toContain("All time");
});
