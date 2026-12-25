// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

const disk = vi.hoisted(() => ({ config: "" }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ReadConfig: async () => disk.config,
  SaveConfig: async (_name: string, content: string) => {
    disk.config = content;
    return "notes";
  },
  ReadRepoConfig: async () => "",
}));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ServiceForm } from "./ServiceForm";

const PLACEHOLDER = { name: "dev", cmd: "echo 'configure me'", cwd: "", port: 0 };

let container: HTMLDivElement;
let root: Root;
const onSaved = vi.fn();

beforeEach(() => {
  disk.config = "name: notes\nroot: ~/notes\nservices:\n  dev: echo 'configure me'\n";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  onSaved.mockReset();
});

function show(replaces?: string) {
  act(() =>
    root.render(
      <ServiceForm
        open
        projectName="notes"
        services={[PLACEHOLDER]}
        profiles={[]}
        replaces={replaces}
        onClose={() => {}}
        onSaved={onSaved}
      />,
    ),
  );
}

function type(name: string, value: string) {
  const field = document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const proto = field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function save(name: string, cmd: string) {
  type("name", name);
  type("cmd", cmd);
  await act(async () => {
    document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  return YAML.parse(disk.config).services;
}

describe("ServiceForm over the placeholder", () => {
  it("gives the new service the placeholder's own name", async () => {
    show("dev");
    expect(await save("dev", "mkdocs serve")).toEqual({ dev: { cmd: "mkdocs serve" } });
  });

  it("leaves nothing of the placeholder under another name", async () => {
    show("dev");
    expect(await save("docs", "mkdocs serve")).toEqual({ docs: { cmd: "mkdocs serve" } });
  });

  it("keeps none of the placeholder's settings", async () => {
    disk.config = "name: notes\nroot: ~/notes\nservices:\n  dev:\n    cmd: echo 'configure me'\n    port: 3000\n";
    show("dev");
    expect(await save("docs", "mkdocs serve")).toEqual({ docs: { cmd: "mkdocs serve" } });
  });

  it("adds beside the services a project already has", async () => {
    show();
    expect(await save("docs", "mkdocs serve")).toEqual({
      dev: "echo 'configure me'",
      docs: { cmd: "mkdocs serve" },
    });
  });
});

describe("ServiceForm's variables", () => {
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label))!;

  it("adds a row for each .env line pasted into a name", async () => {
    show();
    act(() => button("Advanced").click());
    act(() => button("Add").click());
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { getData: () => "PORT=3000\nexport MODE='dev'" } });
    act(() => void document.querySelector('[name="env.0.key"]')!.dispatchEvent(event));
    expect(await save("docs", "mkdocs serve")).toMatchObject({
      docs: { cmd: "mkdocs serve", env: { PORT: "3000", MODE: "dev" } },
    });
  });
});
