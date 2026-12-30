// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { here, there, hostInfo, openUrl, terminal } = vi.hoisted(() => ({
  here: vi.fn(),
  there: vi.fn(),
  hostInfo: vi.fn(),
  openUrl: vi.fn(),
  terminal: { props: null as { command: string; cwd: string; onDone: () => void } | null },
}));
vi.mock("../../../../bridge/commands", () => ({
  ForgeProblem: here,
  PeerInvoke: there,
  GitHostInfo: hostInfo,
  LinearStatus: () => Promise.resolve({ connected: true }),
  MailAccounts: () => Promise.resolve([]),
}));
vi.mock("../../../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: openUrl }));
vi.mock("../../SignInTerminal", () => ({
  SignInTerminal: (props: typeof terminal.props) => {
    terminal.props = props;
    return null;
  },
}));

import { defaultJobDraft, type JobDraft } from "../../../jobsFormat";
import type { ProjectInfo } from "../../../types";
import { EventScheduleRows } from "./EventScheduleRows";
import { JobEditorFooter } from "./JobEditorFooter";
import { THIS_COMPUTER, type JobComputer } from "./useJobComputer";
import { useEventForge } from "./useEventForge";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STUDIO: JobComputer = { slug: "abcdef01", name: "Studio", reachable: true };
const project = (over: Partial<ProjectInfo> = {}) => ({ name: "web", root: "/work/web", ...over }) as ProjectInfo;

let host: HTMLDivElement;
let root: Root;

function Editor({ draft, computer, on }: { draft: JobDraft; computer: JobComputer; on?: ProjectInfo }) {
  const forge = useEventForge(true, draft, computer, on);
  return (
    <>
      <EventScheduleRows draft={draft} patch={() => {}} problem={null} computer={computer} forge={forge} canDuplicate />
      <JobEditorFooter
        draft={draft}
        computer={computer}
        forge={forge}
        hint={null}
        saving={false}
        imagesPending={false}
        canSave
        onSave={() => {}}
      />
    </>
  );
}

const show = (over: Partial<JobDraft>, computer = THIS_COMPUTER, on?: ProjectInfo) =>
  act(async () =>
    root.render(
      <Editor draft={{ ...defaultJobDraft(), scheduleKind: "event", ...over }} computer={computer} on={on} />,
    ),
  );
const link = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label='${label}']`);
const page = () => document.body.textContent ?? "";

beforeEach(() => {
  here.mockReset().mockResolvedValue("signedOut");
  there.mockReset().mockResolvedValue("signedOut");
  hostInfo.mockReset().mockResolvedValue({ kind: "github", host: "", cliFound: true });
  openUrl.mockReset();
  terminal.props = null;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

it("signs in to GitHub without leaving the editor, and drops the row once it's done", async () => {
  await show({ eventOn: "ciFailed" });
  expect(page()).toContain("GitHubNot signed inSign in");
  expect(page()).toContain("Once GitHub is signed in");
  await act(async () => link("Sign in to GitHub")!.click());
  expect(terminal.props).toMatchObject({ command: "gh auth login", cwd: "" });
  here.mockResolvedValue(null);
  await act(async () => terminal.props!.onDone());
  expect(link("Sign in to GitHub")).toBeNull();
  expect(page()).not.toContain("Once GitHub");
});

it("offers the CLI that isn't there, and looks again when the window is back", async () => {
  here.mockResolvedValue("noCli");
  await show({ eventOn: "prOpened" });
  expect(page()).toContain("GitHubNot installedGet it");
  expect(page()).toContain("Once the GitHub CLI (gh) is installed");
  await act(async () => link("Get the GitHub CLI (gh)")!.click());
  expect(openUrl).toHaveBeenCalledWith("https://cli.github.com");
  here.mockResolvedValue(null);
  await act(async () => void window.dispatchEvent(new Event("focus")));
  expect(page()).not.toContain("Not installed");
});

it("asks the computer it runs on about the GitLab its project is on", async () => {
  hostInfo.mockResolvedValue({ kind: "gitlab", host: "gitlab.acme.dev", cliFound: true });
  await show({ eventOn: "prReviewed" }, STUDIO, project());
  expect(there).toHaveBeenCalledWith("abcdef01", "forge_problem", { kind: "gitlab", host: "gitlab.acme.dev" });
  expect(here).not.toHaveBeenCalled();
  expect(page()).toContain("GitLabNot signed in");
  await act(async () => link("Sign in to GitLab")!.click());
  expect(terminal.props).toMatchObject({
    command: "glab auth login --hostname gitlab.acme.dev",
    cwd: "/@peer-abcdef01/",
  });
  expect(page()).toContain("to sign in on Studio, where this automation runs");
});

it("says nothing for events that need neither, or when it can't tell", async () => {
  for (const eventOn of ["serviceCrashed", "agentFinished", "mailReceived"] as const) await show({ eventOn });
  await show({ eventOn: "issueAssigned", eventTracker: "linear" });
  await show({ eventOn: "ciFailed" }, THIS_COMPUTER, project({ isRemote: true }));
  await show({ eventOn: "ciFailed" }, { ...STUDIO, reachable: false });
  expect(here).not.toHaveBeenCalled();
  expect(there).not.toHaveBeenCalled();
  there.mockRejectedValue(new Error("unknown command"));
  await show({ eventOn: "ciFailed" }, STUDIO);
  expect(link("Sign in to GitHub")).toBeNull();
});
