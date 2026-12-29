// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobScopeRow } from "./JobScopeRow";

let telegramChats: { key: string; name: string; kind: string }[] = [];
const onConnect = vi.fn();
const opened = vi.fn();
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => opened(url) }));
vi.mock("../../../../bridge/commands", () => ({
  TelegramStatus: () =>
    Promise.resolve({
      connected: telegramChats.length > 0,
      hasToken: telegramChats.length > 0,
      bot: "lpm_bot",
      chats: telegramChats,
    }),
}));
let jobAccount: JobAccount | null = null;
const onAccountDialog = vi.fn();
vi.mock("../../../hooks/useJobAccount", () => ({ useJobAccount: () => jobAccount }));
vi.mock("../../../hooks/useAgentLimits", () => ({ useAgentLimits: () => ({ limits: {} }) }));
import { defaultJobDraft, type JobDraft } from "../../../jobsFormat";
import type { JobAccount } from "../../../hooks/useJobAccount";
import type { ClaudeAccountsSource } from "../../settings/useClaudeAccountsSource";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let latest: JobDraft;

const OPTIONS = [
  { value: "web", label: "Web" },
  { value: "api", label: "API" },
];

const WORK = { id: "work", label: "Work" };
const SIDE = { id: "side", label: "Side" };

function fakeAccount(fields: Partial<JobAccount> = {}): JobAccount {
  return {
    source: { accounts: [WORK, SIDE] } as unknown as ClaudeAccountsSource,
    defaultName: "Same as Web",
    fallback: "work",
    inUse: "work",
    label: (id) => (id === "default" ? "Main login" : id === "work" ? "Work" : "Side"),
    signedIn: (id) => id !== "side",
    note: null,
    signedOut: null,
    ...fields,
  };
}

function Harness({
  initial,
  lockedScope,
  claude = true,
  options = OPTIONS,
}: {
  initial: JobDraft;
  lockedScope?: string;
  claude?: boolean;
  options?: { value: string; label: string }[];
}) {
  const [draft, setDraft] = useState<JobDraft>(initial);
  latest = draft;
  return (
    <JobScopeRow
      host={null}
      draft={draft}
      patch={(values) => setDraft((d) => ({ ...d, ...values }))}
      options={options}
      lockedScope={lockedScope}
      canDuplicate={draft.targets.length > 0 || draft.everyProject}
      skippedCopies={[]}
      defaultAgent="claude"
      onConnect={onConnect}
      onAccountDialog={onAccountDialog}
      claude={claude}
    />
  );
}

let renders = 0;
const render = (initial: JobDraft = defaultJobDraft(), lockedScope?: string, claude = true) =>
  act(() =>
    root.render(
      <Harness key={++renders} initial={initial} lockedScope={lockedScope} claude={claude} />,
    ),
  );

const trigger = (name: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label^='${name}']`);

const menuButton = (label: string) => {
  const found = [...document.body.querySelectorAll("button")].find(
    (b) => !host.contains(b) && b.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no menu button "${label}"`);
  return found;
};

// A row that says under its name what it means.
const menuRow = (label: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => !host.contains(b) && b.textContent?.startsWith(label),
  )!;

const press = (key: string) =>
  act(() =>
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
  );

const open = (name: string) => act(() => trigger(name)!.click());
const pick = (label: string) => act(() => menuButton(label).click());

beforeEach(() => {
  jobAccount = null;
  onAccountDialog.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("JobScopeRow", () => {
  it("starts standalone and says where that runs", () => {
    render();
    expect(trigger("Runs in")!.textContent).toBe("Standalone");
    open("Runs in");
    expect(document.body.textContent).toContain("runs standalone, in your home folder");
    expect(document.body.textContent).not.toContain("Works on");
  });

  it("picks projects and then what each run works on", () => {
    render();
    open("Runs in");
    pick("Web");
    expect(latest.targets).toEqual(["web"]);
    expect(trigger("Runs in")!.textContent).toBe("Web");

    pick("A fresh copy of it");
    expect(latest.duplicateMode).toBe("copy");
    expect(trigger("Runs in")!.textContent).toBe("Web · copy");
    expect(host.textContent).toContain("Each run works in a new copy");
  });

  it("runs in every project, or goes back to picked ones", () => {
    render({ ...defaultJobDraft(), targets: ["web"] });
    open("Runs in");
    expect(menuRow("Every project").textContent).toBe("Every projectAlso the ones you add later");
    act(() => menuRow("Every project").click());
    expect(latest).toMatchObject({ targets: [], everyProject: true });
    expect(trigger("Runs in")!.textContent).toBe("Every project");
    expect(menuButton("Web").getAttribute("aria-pressed")).toBe("false");
    expect(document.body.textContent).not.toContain("With none picked");
    expect(document.body.textContent).toContain("Works on");
    pick("API");
    expect(latest).toMatchObject({ targets: ["api"], everyProject: false });
    act(() => menuRow("Every project").click());
    act(() => menuRow("Every project").click());
    expect(trigger("Runs in")!.textContent).toBe("Standalone");
  });

  it("says why an email's automation can't run in every project, and lets one that did stop", () => {
    const mail = { ...defaultJobDraft(), scheduleKind: "event" as const, eventOn: "mailReceived" as const };
    render(mail);
    open("Runs in");
    expect(menuRow("Every project").disabled).toBe(true);
    expect(menuRow("Every project").textContent).toContain("An email starts one run, not one in each project");
    render({ ...mail, everyProject: true });
    open("Runs in");
    act(() => menuRow("Every project").click());
    expect(latest.everyProject).toBe(false);
  });

  it("shows a locked scope without offering to change it", () => {
    render({ ...defaultJobDraft(), targets: ["web"] }, "Web");
    open("Runs in");
    expect(() => menuButton("API")).toThrow();
    expect(menuRow("Every project")).toBeUndefined();
    expect(document.body.textContent).toContain("Works on");
  });

  it("offers access only to an AI prompt", () => {
    render();
    expect(trigger("Access")!.textContent).toBe("Full access");
    open("Access");
    act(() => menuRow("Read only").click());
    expect(latest.access).toBe("read");

    render({ ...defaultJobDraft(), runMode: "cmd" });
    expect(trigger("Access")).toBeNull();
  });

  it("marks a read-only run its agent would ignore, and puts it right", () => {
    render({ ...defaultJobDraft(), agent: "opencode", access: "read" });
    expect(host.textContent).toContain("OpenCode always runs with full access, so it can't run read only.");
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Use Full access")!.click());
    expect(latest.access).toBe("full");
    expect(host.textContent).not.toContain("always runs with full access");
  });

  it("finds a project by typing once there are more than eight", () => {
    const names = ["web", "api", "docs", "infra", "mail", "jobs", "auth", "blog"];
    const many = (list: string[]) => list.map((value) => ({ value, label: value }));
    const show = (list: string[]) =>
      act(() => root.render(<Harness key={++renders} initial={defaultJobDraft()} options={many(list)} />));
    const search = () => document.body.querySelector<HTMLInputElement>("input[aria-label='Find a project']");
    show(names);
    open("Runs in");
    expect(search()).toBeNull();

    show([...names, "docs-api"]);
    open("Runs in");
    expect(document.activeElement).toBe(search());
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search(), "docs");
      search()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(() => menuButton("web")).toThrow();
    press("ArrowDown");
    press("ArrowDown");
    expect(document.activeElement).toBe(menuButton("docs-api"));
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(search());
    press("Enter");
    expect(latest.targets).toEqual(["docs"]);
    expect(menuButton("A fresh copy of it")).toBeTruthy();
    press("Escape");
    expect(search()).toBeNull();
    expect(document.activeElement).toBe(trigger("Runs in"));
  });

  it("connects Telegram from the menu, picking it for the job", async () => {
    telegramChats = [];
    onConnect.mockClear();
    render();
    await act(async () => {});
    expect(trigger("Send to")!.textContent).toBe("lpm");
    open("Send to");
    pick("Connect");
    expect(onConnect).toHaveBeenCalledWith("telegram", "connect");
    expect(latest.sendTo).toEqual(["lpm", "telegram"]);
    expect(host.textContent).toContain("Telegram isn't connected yet.");
    expect(host.textContent).toContain("Connect Telegram");
  });

  it("picks among Telegram's chats per job, and adds another from the menu", async () => {
    telegramChats = [
      { key: "ada", name: "Ada", kind: "private" },
      { key: "releases", name: "Releases", kind: "channel" },
    ];
    onConnect.mockClear();
    render({ ...defaultJobDraft(), sendTo: ["lpm", "telegram"] });
    await act(async () => {});
    expect(trigger("Send to")!.textContent).toBe("lpm + Ada");
    open("Send to");
    pick("Releases");
    pick("Ada");
    pick("lpm");
    expect(latest.sendTo).toEqual(["telegram:releases"]);
    expect(trigger("Send to")!.textContent).toBe("Releases");
    expect(host.textContent).toContain("lpm won't notify you about this automation's runs");
    pick("Add a chat");
    expect(onConnect).toHaveBeenCalledWith("telegram", "add");
  });

  it("asks for another place on GitHub from the menu", async () => {
    telegramChats = [];
    render();
    await act(async () => {});
    open("Send to");
    pick("Request another place");
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0][0]).toMatch(/^https:\/\/github\.com\/gug007\/lpm\/issues\/new\?title=Send%20to%3A%20/);
  });

  it("offers to stop sending to a chat that was removed", async () => {
    telegramChats = [{ key: "ada", name: "Ada", kind: "private" }];
    render({ ...defaultJobDraft(), sendTo: ["lpm", "telegram:ops"] });
    await act(async () => {});
    expect(host.textContent).toContain("“ops” isn't one of your Telegram chats any more.");
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Stop sending there")!.click());
    expect(latest.sendTo).toEqual(["lpm"]);
  });

  it("lets an AI prompt report only the runs that found something", () => {
    render();
    expect(trigger("Which runs to report")!.textContent).toBe("Report every run");
    expect(host.textContent).not.toContain("leaves no trace");
    open("Which runs to report");
    pick("Only report findings");
    expect(latest.quiet).toBe(true);
    expect(trigger("Which runs to report")!.textContent).toBe("Only report findings");
    expect(host.textContent).toContain("A run that finds nothing leaves no trace");

    render({ ...defaultJobDraft(), runMode: "cmd", quiet: true });
    expect(trigger("Which runs to report")).toBeNull();
    expect(host.textContent).not.toContain("leaves no trace");
  });

  it("picks the Claude account a prompt's runs use, or follows the project", () => {
    jobAccount = fakeAccount();
    render({ ...defaultJobDraft(), targets: ["web"] });
    expect(trigger("Claude account")!.textContent).toBe("Work");
    open("Claude account");
    pick("SideNot signed in");
    expect(latest.claudeAccount).toBe("side");
    open("Claude account");
    pick("Main login");
    expect(latest.claudeAccount).toBe("");
    open("Claude account");
    act(() => menuButton("Same as WebWork").click());
    expect(latest.claudeAccount).toBeNull();
  });

  it("offers the main login, not a project's account, to a standalone automation", () => {
    jobAccount = fakeAccount({ fallback: "default", inUse: "default" });
    render({ ...defaultJobDraft(), claudeAccount: "work" });
    open("Claude account");
    expect(() => menuButton("Same as WebWork")).toThrow();
    pick("Main login");
    expect(latest.claudeAccount).toBeNull();
  });

  it("adds an account and signs in to one without leaving the editor", () => {
    const side = { id: "side", label: "Side" };
    jobAccount = fakeAccount({ inUse: "side", signedOut: side, note: "Runs on Side instead of Web's account." });
    render({ ...defaultJobDraft(), targets: ["web"], claudeAccount: "side" });
    expect(host.textContent).toContain("Runs on Side instead of Web's account.");
    expect(host.textContent).toContain("Side isn't signed in, so its runs can't start.");
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Sign in")!.click());
    expect(onAccountDialog).toHaveBeenCalledWith({ kind: "signIn", account: side });
    open("Claude account");
    pick("Add account…");
    expect(onAccountDialog).toHaveBeenCalledWith({ kind: "add" });
  });

  it("offers an account only when Claude runs the prompt", () => {
    jobAccount = fakeAccount();
    render(defaultJobDraft(), undefined, false);
    expect(trigger("Claude account")).toBeNull();
    render({ ...defaultJobDraft(), runMode: "cmd" });
    expect(trigger("Claude account")).toBeNull();
  });
});
