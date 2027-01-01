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

import { useAppStore } from "../../store/app";
import type { ProjectInfo, ServiceInfo } from "../../types";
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

function show(replaces?: string, props: Partial<Parameters<typeof ServiceForm>[0]> = {}) {
  act(() =>
    root.render(
      <ServiceForm
        open
        projectName="notes"
        services={[PLACEHOLDER]}
        profiles={[]}
        startProfile=""
        replaces={replaces}
        onClose={() => {}}
        onSaved={onSaved}
        {...props}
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

describe("ServiceForm's port", () => {
  const web = { name: "web", cmd: "pnpm dev", cwd: "", port: 3000 } as ServiceInfo;
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
  const port = () => document.querySelector<HTMLInputElement>('[name="port"]')!;
  const note = () => document.querySelector('[role="status"]')?.textContent ?? "";

  beforeEach(() => {
    const docs = { name: "docs", root: "/docs", allServices: [{ ...web, name: "site", port: 4321 }] };
    const notes = { name: "notes", root: "/notes", allServices: [] };
    useAppStore.setState({ projects: [notes, docs] as unknown as ProjectInfo[] });
  });
  afterEach(() => useAppStore.setState({ projects: [] }));

  it("is in view without opening Advanced, also for a service that has one", () => {
    show();
    expect(port()).toBeTruthy();
    expect(document.querySelector('[name="cwd"]')).toBeNull();
    show(undefined, { services: [web], editing: web });
    expect(port().value).toBe("3000");
    expect(document.querySelector('[name="cwd"]')).toBeNull();
  });

  it("names the service that already has it and offers the next one", async () => {
    show(undefined, { services: [web] });
    type("port", "3000");
    expect(note()).toContain("web already uses port 3000");
    act(() => button("Use 3001")!.click());
    expect(port().value).toBe("3001");
    expect(note()).toBe("");
    type("port", "4321");
    expect(note()).toContain("site in docs already uses port 4321");
  });

  it("can be saved as typed", async () => {
    show(undefined, { services: [web] });
    type("port", "3000");
    expect(await save("api", "pnpm api")).toMatchObject({ api: { cmd: "pnpm api", port: 3000 } });
  });
});

describe("closing the ServiceForm", () => {
  const web = { name: "web", cmd: "pnpm dev", cwd: "", port: 3000 } as ServiceInfo;
  const button = (label: string) =>
    [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === label).at(-1);
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 60))));

  it("offers Save for a changed service, and only Discard while a field is wrong", async () => {
    disk.config = "name: notes\nroot: ~/notes\nservices:\n  web:\n    cmd: pnpm dev\n    port: 3000\n";
    const onClose = vi.fn();
    show(undefined, { services: [web], editing: web, onClose });
    await settle();
    type("cmd", "");
    await settle();
    await act(async () => button("Cancel")!.click());
    expect(document.body.textContent).toMatch(/Discard your changes to web\?They can't be saved yet\. \S/);
    expect(button("Save")).toBeUndefined();
    await act(async () => button("Cancel")!.click());

    type("cmd", "pnpm start");
    await settle();
    await act(async () => button("Cancel")!.click());
    expect(document.body.textContent).toContain("Save your changes to web?");
    await act(async () => button("Save")!.click());
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(YAML.parse(disk.config).services.web.cmd).toBe("pnpm start");
  });
});

describe("the profiles a service starts with", () => {
  const profiles = [
    { name: "default", services: ["web", "api"] },
    { name: "full", services: ["web", "api", "worker"] },
  ];
  const services = ["api", "web", "worker"].map((name) => ({ name, cmd: "x", cwd: "", port: 0 })) as ServiceInfo[];
  const chips = () =>
    [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].map(
      (b) => `${b.textContent}${b.getAttribute("aria-pressed") === "true" ? "*" : ""}`,
    );
  const chip = (name: string) =>
    act(() => [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((b) => b.textContent === name)!.click());
  const saved = () => YAML.parse(disk.config).profiles;

  beforeEach(() => {
    disk.config =
      "services:\n  api: x\n  web: x\n  worker: x\nprofiles:\n  default: [web, api] # daily\n  full:\n    - web\n    - api\n    - worker\n";
  });

  it("puts a new one in the profile Start runs, and shows it there", async () => {
    show(undefined, { services, profiles, startProfile: "default" });
    expect(chips()).toEqual(["default*", "full"]);
    expect(document.body.textContent).toContain("Start runs the default profile.");
    type("name", "mailer");
    expect(document.querySelector("aside")!.textContent).toContain("web · api · mailer");
    await save("mailer", "pnpm run mail:dev");
    expect(saved()).toEqual({ default: ["web", "api", "mailer"], full: ["web", "api", "worker"] });
    expect(disk.config).toContain("# daily");
  });

  it("leaves the profiles alone with none picked", async () => {
    show(undefined, { services, profiles, startProfile: "default" });
    chip("default");
    await save("mailer", "pnpm run mail:dev");
    expect(saved()).toEqual({ default: ["web", "api"], full: ["web", "api", "worker"] });
  });

  it("picks none where Start runs every service, and hides without profiles", () => {
    show(undefined, { services, profiles: profiles.slice(1), startProfile: "" });
    expect(chips()).toEqual(["full"]);
    expect(document.body.textContent).toContain("Start runs every service.");
    show(undefined, { services, profiles: [] });
    expect(document.body.textContent).not.toContain("Starts with");
  });

  it("shows and changes the ones a saved service is in", async () => {
    show(undefined, { services, profiles, startProfile: "default", editing: services[2] });
    expect(chips()).toEqual(["default", "full*"]);
    chip("default");
    chip("full");
    await save("jobs", "x");
    expect(saved()).toEqual({ default: ["web", "api", "jobs"], full: ["web", "api"] });
  });
});
