import { beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  read: vi.fn((): Promise<unknown> => Promise.resolve({ accounts: [{ id: "work", label: "Work" }], mainLabel: "" })),
  save: vi.fn(() => Promise.resolve()),
  peer: vi.fn((): Promise<unknown> => Promise.resolve({ accounts: [] })),
}));

vi.mock("../../bridge/commands", () => ({
  CodexAccounts: calls.read,
  SaveCodexAccounts: calls.save,
  PeerInvoke: calls.peer,
}));

import { codexAccountLabel, useCodexAccountsStore, codexMachine } from "./codexAccounts";

beforeEach(() => {
  useCodexAccountsStore.setState({ machines: {} });
  vi.clearAllMocks();
});

it("names the main login without touching the added accounts, and takes the name away", async () => {
  const { load, rename } = useCodexAccountsStore.getState();
  await load(null);
  expect(codexAccountLabel("", codexMachine(null))).toBe("Main login");
  calls.read.mockResolvedValue({ accounts: [{ id: "work", label: "Work" }], mainLabel: "Personal" });
  await rename(null, "default", "Personal");
  expect(calls.save).toHaveBeenCalledWith([{ id: "work", label: "Work" }], "Personal");
  expect(codexAccountLabel("default", codexMachine(null))).toBe("Personal");
  await rename(null, "default", "");
  expect(calls.save).toHaveBeenLastCalledWith([{ id: "work", label: "Work" }], "");
});

it("leaves the main login's name out when renaming another account", async () => {
  const { load, rename } = useCodexAccountsStore.getState();
  await load("abcdef12");
  await rename("abcdef12", "work", "Studio");
  expect(calls.peer).toHaveBeenCalledWith("abcdef12", "save_codex_accounts", { accounts: [] });
  await rename("abcdef12", "default", "Personal");
  expect(calls.peer).toHaveBeenCalledWith("abcdef12", "save_codex_accounts", { accounts: [], mainLabel: "Personal" });
});
