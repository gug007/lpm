// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledJob } from "../../../hooks/useJobs";
import { nextRunLabel } from "../../../jobNextRun";
import { JobListSections, type JobListActions } from "./JobListSections";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const names = ["runNow", "stop", "toggleEnabled", "skipNext", "open", "edit", "duplicate", "markSeen", "remove"] as const;
const actions = Object.fromEntries(names.map((name) => [name, vi.fn()])) as unknown as JobListActions;
const row = (over: Partial<ScheduledJob>): ScheduledJob => ({ id: "ci", label: "Fix CI", valid: true, enabled: true, ...over });

let host: HTMLDivElement;
let root: Root;

async function menuOf(over: Partial<ScheduledJob>) {
  const rows = [row({ id: "other", label: "Other", unread: 2 }), row(over)];
  await act(async () =>
    root.render(
      <JobListSections rows={rows} zoom={1} scopeLabelFor={() => ""} rowKeyOf={(job) => job.id} actions={actions} />,
    ),
  );
  const target = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Fix CI"))!;
  await act(async () => void target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  const items = [...document.querySelectorAll<HTMLButtonElement>("[data-context-menu] button")];
  return { rows, items, labels: items.map((b) => b.textContent), item: (label: string) => items.find((b) => b.textContent === label)! };
}

beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("has every action of the row, in words", async () => {
  const { rows, labels, item } = await menuOf({ unread: 1 });
  expect(labels).toEqual(["Open", "Run now", "Edit", "Duplicate", "Mark as read", "Turn off", "Remove…"]);
  await act(async () => item("Mark as read").click());
  expect(actions.markSeen).toHaveBeenCalledWith(rows[1]);
  expect(document.querySelector("[data-context-menu]")).toBeNull();
});

it("greys what can't work now, and says why", async () => {
  const off = await menuOf({ enabled: false });
  expect(off.item("Run now").disabled).toBe(true);
  expect(off.item("Run now").title).toBe("Turn it on to run it");
  expect(off.item("Mark as read").disabled).toBe(true);
  await act(async () => off.item("Turn on").click());
  expect(actions.toggleEnabled).toHaveBeenCalledWith(off.rows[1], true);
  const asked = await menuOf({ asks: [{ id: "q", askedAt: 1, status: "open", questions: [] }] });
  expect(asked.item("Run now").title).toBe("Answer or skip its question first");
});

it("stops one that's running, and leaves out what a row can't do", async () => {
  expect((await menuOf({ running: true })).labels).toContain("Stop");
  expect((await menuOf({ source: "repo", schedule: { mode: "manual" } })).labels).toEqual([
    "Open",
    "Run now",
    "Edit",
    "Duplicate",
    "Mark as read",
  ]);
  expect((await menuOf({ valid: false, enabled: false })).labels).toEqual(["Run now", "Edit", "Mark as read", "Remove…"]);
});

describe("leaving out one run", () => {
  const daily = { mode: "calendar" as const, atMinutes: 120, days: [] };
  const [first, second] = [4_102_444_800, 4_102_531_200];

  it("skips the next one, named by its time, and takes it back", async () => {
    const on = await menuOf({ schedule: daily, nextFireAt: first });
    const skip = on.items.find((b) => b.textContent?.startsWith("Skip next run"))!;
    expect(skip.textContent).toBe(`Skip next run${nextRunLabel(first)}`);
    expect(on.items.indexOf(skip)).toBe(on.items.indexOf(on.item("Turn off")) - 1);
    await act(async () => skip.click());
    expect(actions.skipNext).toHaveBeenCalledWith(on.rows[1], true);

    const left = await menuOf({ schedule: daily, nextFireAt: second, skips: first });
    expect(host.textContent).toContain(`Skips ${nextRunLabel(first)}`);
    expect(host.textContent).toContain(`Next run ${nextRunLabel(second)}`);
    const back = left.items.find((b) => b.textContent?.startsWith("Don't skip"))!;
    expect(back.textContent).toBe(`Don't skip${nextRunLabel(first)}`);
    await act(async () => back.click());
    expect(actions.skipNext).toHaveBeenLastCalledWith(left.rows[1], false);
  });

  it("isn't offered where no run comes by itself", async () => {
    const without = [
      { schedule: { mode: "manual" as const }, nextFireAt: null },
      { schedule: daily, nextFireAt: null, enabled: false },
      { schedule: daily, nextFireAt: first, asks: [{ id: "q", askedAt: 1, status: "open" as const, questions: [] }] },
      { schedule: daily, nextFireAt: first, paused: {} },
    ];
    for (const over of without) {
      const { labels } = await menuOf(over);
      expect(labels.some((label) => label?.startsWith("Skip"))).toBe(false);
    }
  });
});
