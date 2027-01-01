// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  ExportConfig: vi.fn(),
  ImportConfig: vi.fn(),
  PreviewImport: vi.fn(),
  LocateImportedProject: vi.fn(),
  BrowseFolder: vi.fn(),
  VaultExportKey: vi.fn(),
  VaultPickBackup: vi.fn(),
  VaultImportKey: vi.fn(),
  VaultBackedUpAt: vi.fn(),
  LoadSettings: vi.fn(),
  SaveSettings: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("../../../bridge/commands", () => commands);
vi.mock("../../notifications/toast", () => ({ toast }));

import type { ImportPreview } from "../../configImport";
import { useSettingsStore } from "../../store/settings";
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
  commands.LoadSettings.mockResolvedValue({});
  useSettingsStore.setState({ exportIncludes: undefined });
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
  const box = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')].find((b) => b.textContent === name)!;
  const ticked = () =>
    [...document.querySelectorAll('[role="checkbox"][aria-checked="true"]')].map((b) => b.textContent);
  const leftOut = () => toast.success.mock.lastCall![1].description;

  it("takes the folders and rewrites along at first, and says what it left out", async () => {
    commands.ExportConfig.mockResolvedValue("/Users/me/lpm-config.tar.gz");
    await show();
    expect(ticked()).toEqual(["Sidebar folders", "Refine with AI"]);
    expect(text()).toContain("Leaves out notes and account sign-ins");
    await press("Export…");
    expect(commands.ExportConfig).toHaveBeenCalledWith({ folders: true, rewrites: true });
    expect(toast.success.mock.lastCall![0]).toBe("Exported to /Users/me/lpm-config.tar.gz");
    expect(leftOut()).toBe("It leaves out notes, to-dos, agent memory and account sign-ins.");
  });

  it("exports what is ticked, and remembers it", async () => {
    commands.ExportConfig.mockResolvedValue("/Users/me/lpm-config.tar.gz");
    await show();
    for (const name of ["Refine with AI", "To-dos", "Agent memory"]) await act(async () => box(name).click());
    await press("Export…");
    expect(commands.ExportConfig).toHaveBeenCalledWith({ folders: true, todos: true, memory: true });
    expect(leftOut()).toBe("It leaves out notes, Refine with AI rewrites and account sign-ins.");
    expect(commands.SaveSettings.mock.lastCall![0]).toMatchObject({ exportIncludes: ["folders", "todos", "memory"] });
    await act(async () => box("Refine with AI").click());
    await press("Export…");
    expect(leftOut()).toBe("It leaves out notes and account sign-ins.");
  });

  const PREVIEW: ImportPreview = {
    path: "/Users/me/lpm-config.tar.gz",
    file: "lpm-config.tar.gz",
    fresh: [{ id: "projects/billing", name: "billing", kind: "project", place: "~/work/billing" }],
    taken: [
      { id: "projects/shop", name: "shop", kind: "project", place: "~/shop", compared: "mine" },
      { id: "projects/docs", name: "docs", kind: "project", place: "~/docs", compared: "file" },
      { id: "templates/rails", name: "rails", kind: "template", compared: "same" },
    ],
    adds: [],
    replaces: ["settings", "globalConfig", "instructions"],
  };
  const REPORT = {
    imported: ["billing", "docs"],
    skipped: ["shop"],
    missingRoots: [] as { project: string; root: string }[],
    missingTools: [],
    backupPath: "/Users/me/.lpm.backup-1",
  };
  const choice = (row: string, label: string) =>
    [...document.querySelectorAll(`[aria-label="${row} exists already"] [role="radio"]`)].find(
      (r) => r.textContent === label,
    ) as HTMLButtonElement;

  it("picks the file first, and changes nothing when that or the dialog is cancelled", async () => {
    commands.PreviewImport.mockResolvedValueOnce(null).mockResolvedValueOnce(PREVIEW);
    await show();
    await press("Import…");
    expect(commands.PreviewImport).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await press("Import…");
    expect(text()).toContain("lpm-config.tar.gz");
    await press("Cancel");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(commands.ImportConfig).not.toHaveBeenCalled();
  });

  it("keeps what exists until it's told to replace it", async () => {
    commands.PreviewImport.mockResolvedValue(PREVIEW);
    commands.ImportConfig.mockResolvedValue(REPORT);
    await show();
    await press("Import…");
    expect(text()).toContain("~/work/billing");
    expect(text()).toContain("yours is newer");
    expect(text()).toContain("template · same as yours");
    expect(text()).toContain("Your settings, global config and AI writing instructions are replaced too.");
    for (const row of ["shop", "docs", "rails"]) {
      expect(choice(row, "Keep mine").getAttribute("aria-checked"), row).toBe("true");
    }
    await act(async () => choice("docs", "Replace").click());
    await press("Import");
    expect(commands.ImportConfig).toHaveBeenCalledWith(PREVIEW.path, ["projects/docs"]);
    expect(text()).toContain("Kept yours (1)");
  });

  it("lists what it adds to the folders, to-dos and memory there are", async () => {
    commands.PreviewImport.mockResolvedValue({
      ...PREVIEW,
      fresh: [],
      taken: [],
      adds: [
        { kind: "folders", count: 2, names: ["Work", "Clients"] },
        { kind: "todos", count: 1, names: [] },
        { kind: "memory", count: 34, names: ["shop", "docs"] },
      ],
    });
    await show();
    await press("Import…");
    const rows = [...document.querySelectorAll('[aria-label="New"] li')].map((row) =>
      [...row.children].map((part) => part.textContent),
    );
    expect(rows).toEqual([
      ["Sidebar folders", "Work, Clients"],
      ["To-dos", "1 to-do"],
      ["Agent memory", "34 sessions · shop, docs"],
    ]);
    expect(document.querySelector('[aria-label="New"]')!.textContent).toMatch(/^New 3/);
    expect(text()).not.toContain("There are no projects or templates in this file.");
  });

  it("replaces every one at once, or goes back to keeping them", async () => {
    commands.PreviewImport.mockResolvedValue(PREVIEW);
    commands.ImportConfig.mockResolvedValue(REPORT);
    await show();
    await press("Import…");
    await press("Replace all");
    expect(choice("rails", "Replace").getAttribute("aria-checked")).toBe("true");
    await press("Keep all mine");
    await press("Import");
    expect(commands.ImportConfig).toHaveBeenCalledWith(PREVIEW.path, []);
  });

  it("points missing projects at their folders, with the ones found beside them", async () => {
    commands.PreviewImport.mockResolvedValue(PREVIEW);
    commands.ImportConfig.mockResolvedValue({
      ...REPORT,
      missingRoots: [
        { project: "billing", root: "~/work/billing" },
        { project: "docs", root: "~/work/docs" },
        { project: "handbook", root: "~/writing/handbook" },
      ],
    });
    const chooseFor = (project: string) =>
      act(async () =>
        document.querySelector<HTMLButtonElement>(`[aria-label="Choose folder for ${project}…"]`)!.click(),
      );
    await show();
    await press("Import…");
    await press("Import");
    expect(text()).toContain("Missing project folders (3)");

    commands.BrowseFolder.mockResolvedValueOnce("");
    await chooseFor("billing");
    expect(commands.LocateImportedProject).not.toHaveBeenCalled();

    commands.BrowseFolder.mockResolvedValue("/Users/me/Projects/billing");
    commands.LocateImportedProject.mockResolvedValueOnce([
      { project: "billing", root: "~/Projects/billing" },
      { project: "docs", root: "~/Projects/docs" },
    ]);
    await chooseFor("billing");
    expect(commands.LocateImportedProject).toHaveBeenCalledWith("billing", "/Users/me/Projects/billing");
    expect(text()).toContain("Missing project folders (1)");
    expect(text()).toContain("~/Projects/docs");
    expect(text()).toContain("~/writing/handbook");

    commands.LocateImportedProject.mockRejectedValueOnce("no access");
    await chooseFor("handbook");
    expect(text()).toContain("Couldn't set the folder: no access");
    expect(text()).toContain("Missing project folders (1)");
  });
});
