// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoginCodeNow, LoginProblems, SiteRow, VaultLogin, VaultLoginHas } from "../../sites";

const mocks = vi.hoisted(() => ({
  check: vi.fn((..._args: unknown[]): Promise<LoginProblems> =>
    Promise.resolve({}),
  ),
  code: vi.fn((_key: string): Promise<LoginCodeNow> => Promise.reject("Not a key.")),
  items: vi.fn((): Promise<VaultLogin[]> => Promise.resolve([])),
  item: vi.fn((..._args: unknown[]): Promise<VaultLoginHas> =>
    Promise.resolve({ username: "", password: true, code: false }),
  ),
  copy: vi.fn((_text: string) => Promise.resolve()),
}));
vi.mock("../../../bridge/commands", () => ({
  LoginCheck: mocks.check,
  LoginCode: mocks.code,
  LoginVaultItems: mocks.items,
  LoginVaultItem: mocks.item,
  SetClipboardText: mocks.copy,
}));

import { LoginDialog } from "./LoginDialog";

const saved: SiteRow = {
  site: "console.acme.dev",
  username: "dev@acme.dev",
  loginId: "l1",
  belongs: "shared",
  owner: "storefront",
  sharedWith: ["docs"],
  mine: true,
  rule: "always",
  code: "key",
  url: "",
  status: "in",
  checked: 1,
  outSince: 0,
  lastAgent: "",
  lastUsed: 0,
  never: false,
  item: "",
};

const KEPT = "storefront already keeps this login.";
const DROPS = "Saving deletes the authenticator key";

let container: HTMLDivElement;
let root: Root;
const onSave = vi.fn((..._args: unknown[]) => Promise.resolve(true));
const onClose = vi.fn();

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.check.mockReset().mockResolvedValue({});
  mocks.code.mockReset().mockRejectedValue("Not a key.");
  mocks.item.mockReset().mockResolvedValue({ username: "", password: true, code: false });
  mocks.copy.mockClear();
  onSave.mockClear();
  onClose.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const text = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label,
  );
const click = (label: string) =>
  act(async () => {
    (
      button(label) ??
      [...document.querySelectorAll("label")].find(
        (l) => l.textContent?.trim() === label,
      )
    )?.click();
  });
const field = (label: string) =>
  [...document.querySelectorAll("label")]
    .find((l) => l.textContent?.trim().startsWith(label))!
    .querySelector("input")!;
const keyField = () =>
  document.querySelector<HTMLInputElement>(
    '[aria-label="Authenticator setup key"]',
  )!;

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function show(editing: SiteRow | null, rows: SiteRow[] = [saved], onePassword = false) {
  await act(async () => {
    root.render(
      <LoginDialog
        project="storefront"
        nameOf={(p) => p}
        editing={editing}
        site=""
        rows={rows}
        projects={["docs"]}
        touchId={false}
        onePassword={onePassword}
        onSave={onSave}
        onClose={onClose}
      />,
    );
  });
}

describe("changing a login with an authenticator key", () => {
  it("warns only while saving would delete the key", async () => {
    await show(saved);
    expect(text()).not.toContain(DROPS);
    await click("None");
    expect(text()).toContain(
      `${DROPS} lpm keeps for this login. The site may not show it to you again.`,
    );
    await click("Authenticator key");
    expect(text()).not.toContain("Saving deletes");
    await click("I sign in");
    expect(text()).toContain(
      "Saving deletes the password and authenticator key lpm keeps for this login.",
    );
  });

  it("says nothing of a key it doesn't keep", async () => {
    const without = { ...saved, code: "ask" as const };
    await show(without, [without]);
    await click("None");
    await click("I sign in");
    expect(text()).not.toContain("Saving deletes");
  });
});

describe("a field that's wrong", () => {
  it("says so under the setup key, until it's typed again", async () => {
    mocks.check.mockResolvedValue({ key: "That's not a setup key." });
    await show(null);
    await type(field("Site"), "auth.acme.dev");
    await type(field("Username"), "ops@acme.dev");
    await type(field("Password"), "hunter2");
    await click("Authenticator key");
    await type(keyField(), "482 913");
    await click("Save login");
    expect(mocks.check).toHaveBeenCalledWith("auth.acme.dev", "482 913");
    expect(onSave).not.toHaveBeenCalled();
    expect(text()).toContain("That's not a setup key.");
    expect(keyField().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(keyField());
    await type(keyField(), "J");
    expect(text()).not.toContain("That's not a setup key.");
    expect(keyField().getAttribute("aria-invalid")).toBe("false");
  });

  it("says so under the site, and saves once it's right", async () => {
    mocks.check.mockResolvedValueOnce({
      site: "Name the site by its address.",
    });
    await show(null);
    await type(field("Site"), "my console");
    await type(field("Username"), "ops@acme.dev");
    await type(field("Password"), "hunter2");
    await click("Save login");
    expect(text()).toContain("Name the site by its address.");
    expect(document.activeElement).toBe(field("Site"));
    await type(field("Site"), "auth.acme.dev");
    expect(text()).not.toContain("Name the site by its address.");
    await click("Save login");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });
});

describe("a new login for a site and username already kept", () => {
  it("offers to change only the password, keeping everything else", async () => {
    await show(null);
    await type(field("Site"), "https://console.acme.dev/login");
    expect(text()).not.toContain(KEPT);
    await type(field("Username"), "dev@acme.dev");
    await type(field("Password"), "n3w-password");
    expect(text()).toContain(
      `${KEPT} Saving here replaces it, along with its authenticator key and settings.`,
    );
    await click("Change only the password");
    expect(text()).toContain("Change the login for console.acme.dev");
    expect(text()).not.toContain(KEPT);
    expect(document.activeElement).toBe(field("Password"));
    await click("Save changes");
    expect(onSave).toHaveBeenCalledWith(
      {
        site: "console.acme.dev",
        username: "dev@acme.dev",
        password: "n3w-password",
        share: "pick",
        projects: ["docs"],
        code: "key",
        key: "",
        rule: "always",
      },
      saved,
    );
  });

  it("names no key the saved login doesn't have", async () => {
    await show(null, [{ ...saved, code: "none" }]);
    await type(field("Site"), "console.acme.dev");
    await type(field("Username"), "dev@acme.dev");
    expect(text()).toContain(
      `${KEPT} Saving here replaces it, along with its settings.`,
    );
  });

  it("warns when a changed login takes another one's place", async () => {
    const other = { ...saved, loginId: "l2", username: "ops@acme.dev" };
    await show(saved, [saved, other]);
    expect(text()).not.toContain(KEPT);
    await type(field("Username"), "ops@acme.dev");
    expect(text()).toContain(KEPT);
    expect(button("Change only the password")).toBeUndefined();
  });
});

describe("a pasted setup key", () => {
  afterEach(() => vi.useRealTimers());

  it("shows the code it makes now, then the next one", async () => {
    vi.useFakeTimers();
    mocks.code.mockResolvedValueOnce({ code: "492018", left: 2 }).mockResolvedValue({ code: "071335", left: 30 });
    await show(null);
    await click("Authenticator key");
    expect(text()).toContain("lpm makes the 6-digit codes");
    await type(keyField(), "JBSW Y3DP");
    expect(mocks.code).toHaveBeenCalledWith("JBSW Y3DP");
    expect(text()).toContain("Code now492 018new one in 2s");
    expect(text()).not.toContain("lpm makes the 6-digit codes");
    await click("Copy");
    expect(mocks.copy).toHaveBeenCalledWith("492018");
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(text()).toContain("Code now071 335new one in 30s");
    const asked = mocks.code.mock.calls.length;
    act(() => root.render(null));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(mocks.code.mock.calls.length).toBe(asked);
  });

  it("is called wrong once it's left alone, and a saved one shows no code", async () => {
    vi.useFakeTimers();
    await show(saved);
    expect(mocks.code).not.toHaveBeenCalled();
    expect(text()).not.toContain("Code now");
    await type(keyField(), "482913");
    expect(text()).not.toContain("Not a key.");
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(text()).toContain("Not a key.");
    expect(keyField().getAttribute("aria-invalid")).toBe("true");
  });
});

describe("a login kept in 1Password", () => {
  const sentry: VaultLogin = {
    id: "i1",
    vaultId: "v1",
    title: "Sentry",
    username: "dev@acme.dev",
    vault: "Dev",
    sites: ["sentry.io"],
  };
  const other: VaultLogin = { ...sentry, id: "i0", title: "GitHub", username: "acme-bot", sites: ["github.com"] };
  const labelled = (label: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
  const press = (label: string) => act(async () => labelled(label)!.click());
  const options = () => [...document.querySelectorAll<HTMLButtonElement>('[role="option"]')];

  beforeEach(() => void mocks.items.mockReset().mockResolvedValue([other, sentry]));

  it("is offered only where 1Password's tool is", async () => {
    await show(null);
    expect(labelled("Use a login from 1Password")).toBeNull();
  });

  it("fills the username, shows the item and saves only the link", async () => {
    mocks.item.mockResolvedValue({ username: "dev@acme.dev", password: true, code: true });
    await show(null, [], true);
    await type(field("Site"), "sentry.io");
    await press("Use a login from 1Password");
    expect(options().map((o) => o.textContent)).toEqual(["Sentrydev@acme.dev · Dev", "GitHubacme-bot · Dev"]);
    await act(async () => options()[0].click());
    expect(mocks.item).toHaveBeenCalledWith("storefront", "i1", "v1");
    expect(field("Username").value).toBe("dev@acme.dev");
    expect(labelled("1Password, Sentry")).not.toBeNull();
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(keyField().placeholder).toContain("Read from 1Password");
    await click("Save login");
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        password: "",
        item: { id: "i1", vaultId: "v1", title: "Sentry" },
        code: "key",
        key: "",
      }),
      null,
    );
  });

  it("keeps a typed username, and won't save an item with no password", async () => {
    mocks.item.mockResolvedValue({ username: "dev@acme.dev", password: false, code: false });
    await show(null, [], true);
    await type(field("Site"), "sentry.io");
    await type(field("Username"), "ops@acme.dev");
    await press("Use a login from 1Password");
    await act(async () => options()[0].click());
    expect(field("Username").value).toBe("ops@acme.dev");
    expect(text()).toContain("“Sentry” has no password in 1Password.");
    expect(button("Save login")!.disabled).toBe(true);
  });

  it("stays when the login is changed, until a password is typed instead", async () => {
    const linked = { ...saved, item: "Sentry", code: "none" as const };
    await show(linked, [linked], true);
    expect(labelled("1Password, Sentry")).not.toBeNull();
    onSave.mockResolvedValueOnce(false);
    await click("Save changes");
    expect(onSave.mock.lastCall![0]).toMatchObject({ password: "" });
    expect(onSave.mock.lastCall![0]).not.toHaveProperty("item");
    await press("Type a password instead");
    expect(button("Save changes")!.disabled).toBe(true);
    await type(field("Password"), "typed");
    await click("Save changes");
    expect(onSave.mock.lastCall![0]).toMatchObject({ password: "typed" });
  });
});
