// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

const disk = vi.hoisted(() => ({ config: "", fails: false }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => disk.config,
  SaveConfig: async (_name: string, content: string) => {
    if (disk.fails) throw new Error("Can't write the config");
    disk.config = content;
    return "notes";
  },
  ReadRepoConfig: async () => "",
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast }));

import type { ServiceInfo } from "../../types";
import { ProfileForm } from "./ProfileForm";

const SERVICES = ["web", "api"].map((name) => ({ name, cmd: "x", cwd: "", port: 0 }) as ServiceInfo);
const editing = { name: "frontend", services: ["web"] };

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 60))));
const button = (label: string) =>
  [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === label).at(-1);
const press = (label: string) => act(async () => button(label)!.click());
const pick = (name: string) =>
  act(async () =>
    [...document.querySelectorAll<HTMLElement>("form button, form label")]
      .find((el) => el.textContent?.startsWith(name))!
      .click(),
  );

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  disk.config = "name: notes\nroot: ~/notes\nservices:\n  web: x\n  api: x\nprofiles:\n  frontend: [web]\n";
  disk.fails = false;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <ProfileForm open projectName="notes" services={SERVICES} profiles={[editing]} editing={editing} onClose={onClose} onSaved={() => {}} />,
    ),
  );
  await settle();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("closing the ProfileForm", () => {
  it("asks nothing when nothing changed", async () => {
    await press("Cancel");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("offers Save, and stays open with the error when that fails", async () => {
    await pick("api");
    await press("Cancel");
    expect(document.body.textContent).toContain("Save your changes to frontend?");
    disk.fails = true;
    await press("Save");
    await settle();
    expect(toast.error).toHaveBeenCalledWith("Can't write the config");
    expect(onClose).not.toHaveBeenCalled();
    disk.fails = false;
    await press("Cancel");
    await press("Save");
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(YAML.parse(disk.config).profiles.frontend).toEqual(["web", "api"]);
  });

  it("offers only Discard while it can't be saved", async () => {
    await pick("web");
    await settle();
    await press("Cancel");
    expect(document.body.textContent).toContain("They can't be saved yet. Pick at least one service.");
    expect(button("Save")).toBeUndefined();
    await press("Discard");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
