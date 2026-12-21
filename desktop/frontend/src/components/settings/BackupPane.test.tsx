// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VaultImportKey = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("../../../bridge/commands", () => ({
  ExportConfig: vi.fn(),
  ImportConfig: vi.fn(),
  VaultExportKey: vi.fn(),
  VaultImportKey,
}));
vi.mock("../../notifications/toast", () => ({ toast }));
vi.mock("./PassphraseModal", () => ({
  PassphraseModal: ({ open, submitLabel, onSubmit }: { open: boolean; submitLabel: string; onSubmit: (p: string) => void }) =>
    open ? <button onClick={() => onSubmit("secret")}>submit {submitLabel}</button> : null,
}));

import { BackupPane } from "./BackupPane";

let container: HTMLDivElement;
let root: Root;

const press = async (text: string) => {
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent === text);
  await act(async () => button?.click());
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<BackupPane />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("restoring the notes key", () => {
  it("says it was imported once it was", async () => {
    VaultImportKey.mockResolvedValue(true);
    await press("Restore…");
    await press("submit Restore");
    expect(VaultImportKey).toHaveBeenCalledWith("secret");
    expect(toast.success).toHaveBeenCalledWith("Vault key imported");
  });

  it("says nothing when no file was picked", async () => {
    VaultImportKey.mockResolvedValue(false);
    await press("Restore…");
    await press("submit Restore");
    expect(VaultImportKey).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
