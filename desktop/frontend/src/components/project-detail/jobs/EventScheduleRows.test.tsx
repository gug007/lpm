// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventScheduleRows } from "./EventScheduleRows";
import { defaultJobDraft, type JobDraft } from "../../../jobsFormat";
import { useAppStore } from "../../../store/app";
import type { ProjectInfo } from "../../../types";

const linearStatus = vi.fn();
const issueLabels = vi.fn();
vi.mock("../../../../bridge/commands", () => ({
  ListBranches: () => Promise.resolve([{ name: "main" }, { name: "release" }]),
  IssueLabels: (...args: unknown[]) => issueLabels(...args),
  LinearStatus: () => linearStatus(),
  LinearConnect: () => Promise.resolve(),
  LinearDisconnect: () => Promise.resolve(),
  GitHostInfo: () => Promise.resolve({ kind: "gitlab", host: "gitlab.com", cliFound: true }),
  PeerInvoke: () => Promise.resolve([]),
  SaveSettings: () => Promise.resolve(),
  LoadSettings: () => Promise.resolve({}),
}));

vi.mock("../../../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let latest: JobDraft;

function Harness({ initial }: { initial: Partial<JobDraft> }) {
  const [draft, setDraft] = useState<JobDraft>({ ...defaultJobDraft(), scheduleKind: "event", ...initial });
  latest = draft;
  return (
    <EventScheduleRows
      draft={draft}
      patch={(values) => setDraft((d) => ({ ...d, ...values }))}
      problem={null}
      project="web"
      canDuplicate
    />
  );
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));

const byText = (label: string) => {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`no button "${label}"`);
  return found;
};

const byLabel = (label: string) => {
  const found = document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!found) throw new Error(`nothing labelled "${label}"`);
  return found;
};

async function render(initial: Partial<JobDraft>) {
  await act(async () => root.render(<Harness initial={initial} />));
  await settle();
}

async function click(el: HTMLElement) {
  await act(async () => el.click());
  await settle();
}

function type(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  useAppStore.setState({
    projects: [{ name: "web", root: "/work/web", allServices: [{ name: "api" }, { name: "worker" }] } as ProjectInfo],
  });
  linearStatus.mockResolvedValue({ connected: false });
  issueLabels.mockResolvedValue(["agent", "bug"]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("event rows", () => {
  it("pick branches from the project's own, and type one that isn't there", async () => {
    await render({ eventOn: "ciFailed" });
    await click(byLabel("Branches"));
    await click(byText("release"));
    expect(latest.eventBranches).toBe("release");
    type(byLabel("Find or type a branch"), "hotfix/*");
    await click(byText("Add “hotfix/*”"));
    expect(latest.eventBranches).toBe("release, hotfix/*");
    await click(byText("Any branch"));
    expect(latest.eventBranches).toBe("");
  });

  it("pick a crashed service from the project's services", async () => {
    await render({ eventOn: "serviceCrashed" });
    await click(byLabel("Services"));
    await click(byText("worker"));
    expect(latest.eventServices).toBe("worker");
  });

  it("start an issue automation in a worktree, from the repository's tracker, with its labels", async () => {
    await render({ eventOn: "ciFailed" });
    await click(byLabel("Event"));
    await click(byText("An issue gets a label"));
    expect(latest.eventOn).toBe("issueLabeled");
    expect(latest.duplicateMode).toBe("worktree");
    expect(byText("GitLab").getAttribute("aria-pressed")).toBe("true");
    expect(byLabel("Runs in").textContent).toContain("A Git worktree named from the issue");
    await click(byLabel("Label"));
    expect(issueLabels).toHaveBeenCalledWith("web", "gitlab");
    await click(byText("agent"));
    expect(latest.eventLabels).toBe("agent");
  });

  it("ask for a Linear key and a team when the issues are on Linear", async () => {
    await render({ eventOn: "issueAssigned" });
    await click(byText("Linear"));
    expect(latest.eventTracker).toBe("linear");
    expect(byLabel("Linear API key")).toBeTruthy();
    type(byLabel("Team"), "eng");
    expect(latest.eventTeam).toBe("eng");
    type(byLabel("Linear API key"), "lin_api_123");
    await click(byText("Connect"));
    expect(byText("Disconnect")).toBeTruthy();
  });
});
