// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CopyScripts } from "../copyScripts";

const bridge = vi.hoisted(() => ({
  CopyScripts: vi.fn(),
  SetCopyScripts: vi.fn(),
  AllowCopyScripts: vi.fn(),
}));
vi.mock("../../bridge/commands", () => bridge);
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { CopyScriptsSection } from "./CopyScriptsSection";
import { useCopyScripts, type CopyScriptsForm } from "./useCopyScripts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answer = (setup: string, cleanup = "", repo = "", held = false): CopyScripts => ({
  setup: { command: setup, repo, held },
  cleanup: { command: cleanup, repo: "", held: false },
});

let host: HTMLDivElement;
let root: Root;
let form: CopyScriptsForm;

function Harness({ project }: { project: string }) {
  form = useCopyScripts(project);
  return <CopyScriptsSection form={form} session={1} originalName="Shop" item="worktree" />;
}

const render = (project = "shop") => act(async () => root.render(<Harness project={project} />));
const header = () => host.querySelector<HTMLButtonElement>("button[aria-expanded]");
const field = (name: string) => host.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${name}"]`);

beforeEach(() => {
  Object.values(bridge).forEach((fn) => fn.mockReset());
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("CopyScriptsSection", () => {
  it("stays closed until it's opened, saying what's set", async () => {
    bridge.CopyScripts.mockResolvedValue(answer("npm ci"));
    await render();
    expect(header()?.textContent).toBe("AdvancedSetup script");
    expect(field("Setup script")).toBeNull();
    act(() => header()?.click());
    expect(field("Setup script")?.value).toBe("npm ci");
    expect(field("Cleanup script")?.value).toBe("");
  });

  it("isn't there where the scripts can't be read", async () => {
    bridge.CopyScripts.mockRejectedValue("Command copy_scripts not found");
    await render();
    expect(host.textContent).toBe("");
  });

  it("saves what was typed once, and says when it couldn't", async () => {
    bridge.CopyScripts.mockResolvedValue(answer(""));
    bridge.SetCopyScripts.mockResolvedValueOnce(answer("make db")).mockRejectedValueOnce("disk full");
    await render();
    expect(form.unsaved()).toBe(false);
    act(() => form.edit({ setup: "make db" }));
    expect(form.unsaved()).toBe(true);
    let saved: boolean[] = [];
    await act(async () => {
      saved = await Promise.all([form.save(), form.save()]);
    });
    expect(saved).toEqual([true, true]);
    expect(bridge.SetCopyScripts.mock.calls).toEqual([["shop", "make db", ""]]);

    act(() => form.edit({ cleanup: "make drop" }));
    await act(async () => {
      saved = [await form.save()];
    });
    expect(saved).toEqual([false]);
    expect(form.unsaved()).toBe(true);
  });

  it("asks before a repo's script runs", async () => {
    bridge.CopyScripts.mockResolvedValue(answer("npm ci", "", "npm ci", true));
    bridge.AllowCopyScripts.mockResolvedValue(answer("npm ci", "", "npm ci"));
    await render();
    expect(header()?.textContent).toContain("need your OK");
    act(() => header()?.click());
    const allow = [...host.querySelectorAll("button")].find((b) => b.textContent === "Allow");
    await act(async () => allow?.click());
    expect(bridge.AllowCopyScripts).toHaveBeenCalledWith("shop");
    expect(host.textContent).not.toContain("until you allow");
    expect(host.textContent).toContain("From .lpm.yml");
  });
});
