// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  ExportConfig: vi.fn(),
  ImportConfig: vi.fn(),
  VaultExportKey: vi.fn(),
  VaultPickBackup: vi.fn(),
  VaultImportKey: vi.fn(),
  VaultBackedUpAt: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("../../../bridge/commands", () => commands);
vi.mock("../../notifications/toast", () => ({ toast }));

import { BackupPane } from "./BackupPane";

let container: HTMLDivElement;
let root: Root;

const FILE = { path: "/Users/me/Documents/lpm-vault-studio.json", name: "lpm-vault-studio.json" };
const text = () => document.body.textContent ?? "";
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const press = async (name: string) => {
  const target = button(name);
  expect(target, name).toBeDefined();
  await act(async () => target!.click());
};
const passwords = () => [...document.querySelectorAll<HTMLInputElement>('input[type="password"]')];
const type = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const show = async () => {
  await act(async () => root.render(<BackupPane />));
};

beforeEach(() => {
  commands.VaultBackedUpAt.mockResolvedValue(null);
  commands.VaultPickBackup.mockResolvedValue(FILE);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.resetAllMocks();
});

describe("restoring the notes key", () => {
  it("stays open with the file and password after a wrong one, and can be tried again", async () => {
    commands.VaultImportKey.mockResolvedValueOnce("wrongPassword").mockResolvedValueOnce("restored");
    await show();
    await press("Restore…");
    expect(button("Restore")!.disabled).toBe(true);
    await press("Choose file…");
    await type(passwords()[0], "hunter2pas");
    await press("Restore");

    expect(text()).toContain("That password doesn't open this file.");
    expect(text()).toContain(FILE.name);
    expect(passwords()[0].value).toBe("hunter2pas");
    expect(toast.error).not.toHaveBeenCalled();

    await type(passwords()[0], "hunter2pass");
    expect(text()).not.toContain("That password doesn't open this file.");
    await press("Restore");
    expect(commands.VaultImportKey).toHaveBeenLastCalledWith(FILE.path, "hunter2pass");
    expect(toast.success).toHaveBeenCalledWith("Encryption key restored");
    expect(passwords()).toHaveLength(0);
  });

  it("says a file isn't a backup rather than blaming the password", async () => {
    commands.VaultImportKey.mockResolvedValue("notABackup");
    await show();
    await press("Restore…");
    await press("Choose file…");
    await type(passwords()[0], "hunter2pass");
    await press("Restore");
    expect(text()).toContain("This file isn't a backup of an lpm key");
    expect(text()).not.toContain("That password doesn't open this file.");
  });

  it("keeps the chosen file when picking another is cancelled", async () => {
    await show();
    await press("Restore…");
    await press("Choose file…");
    commands.VaultPickBackup.mockResolvedValue(null);
    await press("Change…");
    expect(text()).toContain(FILE.name);
  });

  it("starts empty each time it opens", async () => {
    await show();
    await press("Restore…");
    await press("Choose file…");
    await type(passwords()[0], "hunter2pass");
    await press("Cancel");
    await press("Restore…");
    expect(passwords()[0].value).toBe("");
    expect(text()).toContain("No backup file chosen");
  });
});

describe("the notes key's backup", () => {
  const backUp = async () => {
    await press("Back up…");
    const [password, again] = passwords();
    await type(password, "hunter2pass");
    await type(again, "hunter2pass");
    await press("Back up");
  };

  it("swaps the warning for the date once an export finished", async () => {
    await show();
    expect(text()).toContain("Without a backup");
    commands.VaultExportKey.mockResolvedValue("/Users/me/Documents/lpm-vault-studio.json");
    commands.VaultBackedUpAt.mockResolvedValue(Date.now());
    await backUp();
    expect(text()).toContain("Key backed up today.");
    expect(text()).not.toContain("Without a backup");
    expect(button("Back up again…")).toBeDefined();
  });

  it("keeps warning when the backup was cancelled, or its record can't be read", async () => {
    await show();
    commands.VaultExportKey.mockResolvedValue("");
    commands.VaultBackedUpAt.mockRejectedValue("denied");
    await backUp();
    expect(text()).toContain("Without a backup");
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("exporting and importing the config", () => {
  it("says what an export leaves out before and after it", async () => {
    commands.ExportConfig.mockResolvedValue("/Users/me/lpm-config.tar.gz");
    await show();
    expect(text()).toContain("Leaves out notes, to-dos, agent memory");
    await press("Export…");
    expect(toast.success).toHaveBeenCalledWith(
      "Exported to /Users/me/lpm-config.tar.gz",
      expect.objectContaining({ description: expect.stringContaining("notes, to-dos, agent memory") }),
    );
  });

  it("warns that settings are replaced whatever is ticked", async () => {
    commands.ImportConfig.mockResolvedValue(null);
    await show();
    await press("Import…");
    expect(text()).toContain("are always replaced by the ones in the file");
    await press("Choose file…");
    expect(commands.ImportConfig).toHaveBeenCalledWith(false);
  });
});
