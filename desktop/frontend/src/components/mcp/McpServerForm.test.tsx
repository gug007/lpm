// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { McpServerForm as Form, McpServerList } from "../../mcpServers";
import { draftOf, newDraft, type McpDraft } from "./mcpDraft";
import { McpServerForm } from "./McpServerForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIST: McpServerList = {
  hasProject: true,
  unsupported: null,
  servers: [],
  errors: [],
  claudeTrusted: true,
  codexTrusted: true,
};

const FORM: Form = {
  key: "project:postgres",
  name: "postgres",
  group: "project",
  private: false,
  transport: "stdio",
  command: "npx",
  args: ["pg"],
  url: "",
  env: [{ key: "PGPASSWORD", value: null, fromShell: null, hidden: true }],
  headers: [],
  agents: ["claude"],
  base: {},
  json: "{}",
};

let container: HTMLDivElement;
let root: Root;
let latest: McpDraft;
const onSave = vi.fn();

function Harness({ start }: { start: McpDraft }) {
  const [draft, setDraft] = useState(start);
  latest = draft;
  return (
    <McpServerForm
      draft={draft}
      list={LIST}
      projectLabel="web"
      saving={false}
      onChange={setDraft}
      onSave={onSave}
      onRemove={() => {}}
    />
  );
}

const input = (label: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
const save = () => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Save"))!;

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onSave.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("McpServerForm", () => {
  it("shows a written value as kept and saves only once it's changed", () => {
    act(() => root.render(<Harness start={draftOf(FORM)} />));
    const secret = input("Value of PGPASSWORD")!;
    expect(secret.type).toBe("password");
    expect(secret.value).toBe("");
    expect(secret.placeholder).toContain("kept as it is");
    expect(save().disabled).toBe(true);
    type(container.querySelector("textarea")!, "pg\n--read-only");
    expect(save().disabled).toBe(false);
    act(() => {
      container.querySelector("form")!.dispatchEvent(new KeyboardEvent("keydown", { key: "s", metaKey: true, bubbles: true }));
    });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("says what's missing on a new server, and names the files it writes", () => {
    act(() => root.render(<Harness start={newDraft(true)} />));
    type(container.querySelector<HTMLInputElement>('input[placeholder="context7"]')!, "my server");
    expect(latest.name).toBe("my-server");
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Type the command that starts the server.");
    expect(save().disabled).toBe(true);
    expect(container.textContent).toContain("Saved in .mcp.json and .codex/config.toml");
  });

  it("switches a variable to come from the shell, named after its key", () => {
    act(() => root.render(<Harness start={draftOf(FORM)} />));
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="PGPASSWORD from your shell"]')!.click());
    expect(latest.env[0]).toMatchObject({ fromShell: true, value: "PGPASSWORD" });
    expect(input("Shell variable for PGPASSWORD")!.value).toBe("PGPASSWORD");
  });

  it("blocks Codex for an SSE server", () => {
    act(() => root.render(<Harness start={{ ...newDraft(true), name: "s", agents: ["claude"] }} />));
    act(() => [...container.querySelectorAll("button")].find((b) => b.textContent === "SSE URL")!.click());
    const codex = [...container.querySelectorAll<HTMLButtonElement>('[aria-labelledby="mcp-agents-label"] button')].find(
      (b) => b.textContent === "Codex",
    )!;
    expect(codex.disabled).toBe(true);
    expect(codex.title).toBe("Codex doesn't support SSE servers.");
  });
});
