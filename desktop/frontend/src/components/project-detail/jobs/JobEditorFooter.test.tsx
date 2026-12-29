// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultJobDraft, type JobDraft } from "../../../jobsFormat";
import { useMailStatus } from "../../../store/mailStatus";
import { JobEditorFooter } from "./JobEditorFooter";
import { THIS_COMPUTER, type JobComputer } from "./useJobComputer";

vi.hoisted(() => {
  process.env.TZ = "Asia/Dubai";
});
vi.mock("../../../../bridge/commands", () => ({
  MailAccounts: () => Promise.resolve([]),
  PeerInvoke: () => Promise.resolve([]),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SERVER: JobComputer = {
  slug: "srv",
  name: "build-server",
  reachable: true,
  clock: { machine: "build-server", zone: { name: "UTC", offset: 0 } },
};
const mail: JobDraft = { ...defaultJobDraft(), scheduleKind: "event", eventOn: "mailReceived" };

// "Fri, Dec 25" as this computer's region writes it.
const date = (day: string) =>
  new Date(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

let host: HTMLDivElement;
let root: Root;

const lines = (draft: JobDraft, computer: JobComputer, onTurnOn?: () => void) => {
  act(() =>
    root.render(
      <JobEditorFooter
        draft={draft}
        computer={computer}
        onTurnOn={onTurnOn}
        hint={null}
        saving={false}
        imagesPending={false}
        canSave
        onSave={() => {}}
      />,
    ),
  );
  return [...host.querySelectorAll("p")].map((p) => p.textContent);
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T06:00:00Z"), toFake: ["Date"] });
  useMailStatus.setState({ accounts: {} });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

it("says the first run on both clocks", () => {
  const daily = { ...defaultJobDraft(), time: "09:00" };
  expect(lines(daily, SERVER)).toEqual([`First run ${date("2026-12-25")} around 09:00 (13:00 here)`, "Then every day"]);
  expect(lines(daily, THIS_COMPUTER)[0]).toBe(`First run ${date("2026-12-26")} around 09:00`);
});

it("says one that is off is off, until it's turned on", () => {
  const daily = { ...defaultJobDraft(), time: "09:00" };
  const onTurnOn = vi.fn();
  expect(lines(daily, THIS_COMPUTER, onTurnOn)).toEqual([
    "This automation is off",
    `Once on, it runs ${date("2026-12-26")} around 09:00Turn on`,
  ]);
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Turn on")!.click());
  expect(onTurnOn).toHaveBeenCalled();
  expect(host.textContent).not.toContain("Next run");
});

it("says what an email automation still waits for", () => {
  const work = { id: "w", name: "Work", address: "dana@acme.dev", state: "listening" as const };
  useMailStatus.setState({ accounts: { "": [], srv: [work] } });
  expect(lines(mail, THIS_COMPUTER)).toEqual(["Runs when an email arrives", "Once Gmail is connected"]);
  expect(lines(mail, SERVER)).toEqual(["Runs when an email arrives"]);
  expect(lines({ ...mail, eventAccount: "Wrok" }, SERVER)[1]).toBe("Once Wrok is connected");
  expect(lines(mail, { ...SERVER, reachable: false })).toEqual(["Runs when an email arrives"]);
});
