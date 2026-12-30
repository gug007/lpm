// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";
import { VisualConfigEditor } from "../VisualConfigEditor";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../hooks/useClaudeAccountsOf", () => ({
  useClaudeAccountsOf: () => ({ accounts: [], statuses: {}, usage: {}, pool: null }),
}));
vi.mock("../../store/claudeAccountPin", () => ({ openClaudeAccountSettings: vi.fn() }));

const FILE = `name: shop
services:
  web:
    cmd: pnpm dev
    env:
      API: https://api.test
    reuse: true
  worker: pnpm worker
profiles:
  full: [web, worker]
actions:
  deploy:
    cmd: ./deploy.sh
    inputs:
      stage:
        label: Stage
        type: radio
        options: [staging, prod]
`;

let container: HTMLDivElement;
let root: Root;
let file: string;
let setFile: (yaml: string) => void;
let save: () => void;
let writes: number;

function Editor() {
  const [content, setContent] = useState(FILE);
  const [saved, setSaved] = useState(FILE);
  save = () => setSaved(content);
  file = content;
  setFile = setContent;
  const onChange = (yaml: string) => {
    writes += 1;
    setContent(yaml);
  };
  return <VisualConfigEditor projectName="shop" content={content} saved={saved} onChange={onChange} onEditYaml={() => {}} />;
}

const config = () => YAML.parse(file);
const button = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text))!;
const click = (el: HTMLElement) => act(async () => el.click());
const inputs = (placeholder: string) => [
  ...container.querySelectorAll<HTMLInputElement>(`input[placeholder="${placeholder}"]`),
];
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const change = (el: HTMLInputElement, value: string) =>
  act(async () => {
    setValue.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
// A key at a time, as someone types it.
const type = async (find: () => HTMLInputElement, text: string) => {
  for (let i = 1; i <= text.length; i++) await change(find(), text.slice(0, i));
};

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  writes = 0;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Editor />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("variables in the Config form", () => {
  it("adds an empty row with the cursor in it, and leaves the file alone until it has a name", async () => {
    await click(button("worker"));
    await click(button("Add variable"));
    expect(inputs("KEY")).toHaveLength(1);
    expect(document.activeElement).toBe(inputs("KEY")[0]);
    expect(writes).toBe(0);
    await type(() => inputs("KEY")[0], "PORT");
    await type(() => inputs("value")[0], "3000");
    expect(config().services.worker).toEqual({ cmd: "pnpm worker", env: { PORT: "3000" } });
  });

  it("keeps a variable whose name passes through one that exists", async () => {
    await click(button("web"));
    await click(button("Add variable"));
    await type(() => inputs("KEY")[1], "API");
    expect(container.textContent).toContain("Not saved: “API” is already used above.");
    expect(config().services.web.env).toEqual({ API: "https://api.test" });
    await change(inputs("KEY")[1], "API_KEY");
    expect(container.textContent).not.toContain("Not saved");
    expect(config().services.web.env).toEqual({ API: "https://api.test", API_KEY: "" });
  });

  it("keeps the value while the name is cleared and typed again", async () => {
    await click(button("web"));
    await change(inputs("KEY")[0], "");
    expect(inputs("value")[0].value).toBe("https://api.test");
    expect(container.textContent).toContain("Not saved until it has a name.");
    expect(config().services.web.env).toBeUndefined();
    await type(() => inputs("KEY")[0], "URL");
    expect(config().services.web.env).toEqual({ URL: "https://api.test" });
  });

  it("turns .env lines pasted into a name into a row each", async () => {
    await click(button("web"));
    await click(button("Add variable"));
    const event = new Event("paste", { bubbles: true, cancelable: true });
    const text = '# from .env\nAPI=https://api.live\nPORT=3000\nNAME="Acme Shop"\n';
    Object.defineProperty(event, "clipboardData", { value: { getData: () => text } });
    await act(async () => void inputs("KEY")[1].dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(inputs("KEY").map((i) => i.value)).toEqual(["API", "PORT", "NAME"]);
    expect(config().services.web.env).toEqual({ API: "https://api.live", PORT: "3000", NAME: "Acme Shop" });
  });

  it("reads the file again when it changes elsewhere", async () => {
    await click(button("web"));
    await click(button("Add variable"));
    await type(() => inputs("KEY")[1], "MODE");
    await act(async () => setFile(FILE));
    expect(inputs("KEY").map((i) => i.value)).toEqual(["API"]);
  });
});

describe("other named rows in the Config form", () => {
  it("adds an input prompt, and keeps what the form doesn't show of one being renamed", async () => {
    await click(button("deploy"));
    await click(button("Add input"));
    expect(inputs("key")).toHaveLength(2);
    expect(writes).toBe(0);
    await change(inputs("key")[0], "");
    await type(() => inputs("key")[0], "target");
    expect(config().actions.deploy.inputs).toEqual({
      target: { label: "Stage", type: "radio", options: ["staging", "prod"] },
    });
  });

  it("keeps a service while its name is cleared, or matches another", async () => {
    await click(button("web"));
    await change(inputs("frontend")[0], "");
    expect(container.textContent).toContain("Not saved until it has a name.");
    await type(() => inputs("frontend")[0], "worker");
    expect(config().services.worker).toEqual({ cmd: "pnpm dev", env: { API: "https://api.test" }, reuse: true });
    await change(inputs("frontend")[0], "site");
    expect(Object.keys(config().services)).toEqual(["site", "worker"]);
    expect(config().services.worker).toBe("pnpm worker");
    expect(config().services.site.reuse).toBe(true);
  });
});

describe("a removed row in the Config form", () => {
  const remove = (name: string) => click(container.querySelector<HTMLElement>(`[aria-label="Remove ${name}"]`)!);
  const lines = () => [...container.querySelectorAll('[role="status"]')].map((l) => l.textContent);
  const undo = (name: string) => click(container.querySelector<HTMLElement>(`[aria-label="Undo removing ${name}"]`)!);

  it("leaves a line that puts it back, with the other edits untouched", async () => {
    await remove("web");
    expect(lines()).toEqual(["webremoved, also from the profile full"]);
    expect(config().profiles).toEqual({ full: ["worker"] });
    await click(button("worker"));
    await change(inputs("npm run dev")[0], "pnpm worker --watch");
    await undo("web");
    expect(lines()).toEqual([]);
    expect(inputs("npm run dev").map((i) => i.value)).toEqual(["pnpm worker --watch"]);
    expect(config().profiles).toEqual({ full: ["web", "worker"] });
    expect(config().services).toEqual({ ...YAML.parse(FILE).services, worker: "pnpm worker --watch" });
    expect(Object.keys(config().services)).toEqual(["web", "worker"]);
  });

  it("stays where the only row of a section was, until the file is saved", async () => {
    await remove("deploy");
    expect(lines()).toEqual(["deployremoved"]);
    expect(config().actions).toBeUndefined();
    await act(async () => save());
    expect(lines()).toEqual([]);
    expect(button("Add action")).toBeUndefined();
  });

  it("goes when the edits are discarded", async () => {
    await remove("full");
    await act(async () => setFile(FILE));
    expect(lines()).toEqual([]);
  });
});
