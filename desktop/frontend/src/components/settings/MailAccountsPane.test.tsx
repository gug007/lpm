// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MailAccountsPane } from "./MailAccountsPane";
import type { MailAccount } from "./mailCommands";
import type { MailUse, MailUses } from "./mailUses";
import { LOCAL_MACHINE } from "../../settingsMachine";
import { SettingsTargetContext, type SettingsTarget } from "./settingsTarget";

vi.mock("../../../bridge/commands", () => ({}));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../ui/Modal", () => ({
  Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));
vi.mock("./MailAutomationEditor", () => ({
  MailAutomationEditor: ({ account, onSaved }: { account: MailAccount; onSaved: () => void }) => (
    <button type="button" onClick={onSaved}>{`Save for ${account.name}`}</button>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REFUSED = "Gmail didn't accept the app password. Make a new one and sign in again.";
let accounts: MailAccount[];
let uses: () => Promise<MailUses>;
const mail = {
  uses: vi.fn(() => uses()),
  list: vi.fn(() => Promise.resolve(accounts)),
  add: vi.fn((name: string, address: string) => {
    accounts = accounts.map((a) => (a.address === address ? { ...a, name, state: "connecting" } : a));
    return Promise.resolve(accounts[0]);
  }),
  remove: vi.fn((id: string) => {
    accounts = accounts.filter((a) => a.id !== id);
    return Promise.resolve();
  }),
};

const use = (label: string, over: Partial<MailUse> = {}): MailUse => ({
  id: label,
  label,
  project: "",
  paused: false,
  anyAccount: false,
  ...over,
});
const usedBy = (list: Record<string, MailUse[]>, unreadable = 0) => () =>
  Promise.resolve({ accounts: list, unreadable });
const dialog = () => host.querySelector("[role=dialog]")!;
const target = { machine: LOCAL_MACHINE, commands: { mail } } as unknown as SettingsTarget;
const show = () =>
  act(async () =>
    root.render(
      <SettingsTargetContext value={target}>
        <MailAccountsPane />
      </SettingsTargetContext>,
    ),
  );
const click = (text: string, within: Element = host) =>
  act(async () => [...within.querySelectorAll("button")].find((b) => b.textContent === text)!.click());

let host: HTMLDivElement;
let root: Root;

const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const input = (label: string) =>
  document.getElementById(
    [...host.querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor,
  ) as HTMLInputElement;

beforeEach(() => {
  accounts = [
    { id: "w", name: "Work", address: "dana@acme.dev", state: "problem", problem: REFUSED, signInAgain: true },
    { id: "p", name: "Personal", address: "dana.k@gmail.com", state: "problem", problem: "Can't reach Gmail: offline" },
  ];
  uses = usedBy({ w: [], p: [] });
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("offers to sign in again only where a new app password would help", async () => {
  await show();
  expect(host.textContent).toContain(REFUSED);
  expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "Sign in again")).toHaveLength(1);

  await act(async () => button("Sign in again")!.click());
  expect(input("Gmail address").value).toBe("dana@acme.dev");
  expect(input("Gmail address").readOnly).toBe(true);
  expect(input("Name").value).toBe("Work");
  expect(document.activeElement).toBe(input("App password"));

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input("App password"), "abcd");
    input("App password").dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("Sign in")!.click());
  expect(mail.add).toHaveBeenCalledWith("Work", "dana@acme.dev", "abcd");
  expect(host.querySelector("label")).toBeNull();
  expect(host.textContent).toContain("Connecting…");
  expect(host.textContent).not.toContain(REFUSED);
});

it("says which automations stop before an account is removed, as of then", async () => {
  await show();
  uses = usedBy({
    w: [use("Triage support mail", { project: "saas-app" }), use("File invoices", { paused: true })],
    p: [],
  });
  await click("Remove");
  expect(mail.remove).not.toHaveBeenCalled();
  expect(dialog().textContent).toContain("Remove Work?");
  expect(dialog().textContent).toContain("2 automations start from its mail and will stop:");
  expect([...dialog().querySelectorAll("li")].map((li) => li.textContent)).toEqual([
    "Triage support mail in saas-app",
    "File invoices (paused)",
  ]);
  await click("Remove", dialog());
  expect(mail.remove).toHaveBeenCalledWith("w");
});

it("leaves the list out when nothing uses the account, but never when that isn't known", async () => {
  await show();
  await click("Remove");
  expect(dialog().textContent).not.toContain("automation");
  expect(dialog().textContent).toContain("lpm forgets the app password too.");
  await click("Cancel", dialog());

  uses = () => Promise.reject(new Error("unknown command"));
  await click("Remove");
  expect(dialog().textContent).toContain("lpm couldn't check which automations start from its mail.");
  await click("Cancel", dialog());

  uses = usedBy({ w: [], p: [] }, 1);
  await click("Remove");
  expect(dialog().textContent).toContain("1 automation couldn't be read");
});

it("says an automation for every account carries on while there is another", async () => {
  await show();
  uses = usedBy({ w: [use("Digest", { anyAccount: true })], p: [] });
  await click("Remove");
  expect(dialog().textContent).toContain("Digest listens to every account and carries on with the others.");
  expect(dialog().querySelector("li")).toBeNull();
});

it("offers a new automation for an account nothing uses, until one does", async () => {
  accounts = [{ id: "w", name: "Work", address: "dana@acme.dev", state: "off" }];
  await show();
  expect(host.textContent).toContain("Connected. It starts listening once an automation uses it.");
  await click("New automation");
  uses = usedBy({ w: [use("Triage", { paused: true })] });
  await click("Save for Work");
  expect(button("New automation")).toBeUndefined();
  expect(host.textContent).toContain("Not listening: Triage is paused");
});

it("offers none while it isn't known whether one uses the account", async () => {
  accounts = [{ id: "w", name: "Work", address: "dana@acme.dev", state: "off" }];
  uses = () => Promise.reject(new Error("offline"));
  await show();
  expect(button("New automation")).toBeUndefined();
  expect(host.textContent).toContain("Not listening now");
});

it("keeps what was typed when an account turns up, and takes no answer for none", async () => {
  accounts = [];
  mail.list.mockRejectedValueOnce(new Error("offline"));
  vi.useFakeTimers();
  try {
    await show();
    expect(host.textContent).toContain("Couldn't read the mail accounts.");
    expect(host.querySelector("label")).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(4000));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input("Name"), "Home");
      input("Name").dispatchEvent(new Event("input", { bubbles: true }));
    });
    accounts = [{ id: "w", name: "Work", address: "dana@acme.dev", state: "off" }];
    await act(async () => vi.advanceTimersByTimeAsync(4000));
    expect(host.textContent).toContain("Work");
    expect(input("Name").value).toBe("Home");
  } finally {
    vi.useRealTimers();
  }
});
