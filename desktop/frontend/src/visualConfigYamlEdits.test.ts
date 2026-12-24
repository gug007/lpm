import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { parseYaml, serializeToYaml, type ConfigForm, type ServiceEntry } from "./visualConfigYaml";

const FILE = `name: billing-app
root: ~/code/billing-app

# Billing: ask the team before changing ports
services:
  # The public API. Keep --inspect off in shared terminals.
  api:
    cmd: node api.js
    port: 20105 # the mobile app has this port built in
    env:
      LOG_LEVEL: debug
  web:
    cmd: node web.js
    port: 20106
    dependsOn: [api]
actions:
  report:
    cmd: node report.js --from 2026-01-01 --columns date,customer,amount,status --sort amount --limit 50
    confirm: false
  # Only from main, after the tests pass
  deploy:
    label: Deploy
    actions:
      staging: echo deployed to staging
  lint:
    cmd: npm run lint # quick
  # A place for the team's button
  check:
    position: 3
profiles:
  full: [api, web]
  backend: [api] # no browser
`;

function edit(file: string, change: (form: ConfigForm) => Partial<ConfigForm>): string {
  const form = parseYaml(file);
  return serializeToYaml({ ...form, ...change(form) }, file);
}

const service = (key: string, patch: Partial<ServiceEntry>) => (form: ConfigForm) => ({
  services: form.services.map((s) => (s.key === key ? { ...s, ...patch } : s)),
});

function changedLines(before: string, after: string): string[] {
  const had = before.split("\n");
  return after.split("\n").filter((line) => !had.includes(line));
}

describe("editing a file someone wrote", () => {
  it("leaves a file nothing changed in as it is", () => {
    expect(edit(FILE, () => ({}))).toBe(FILE);
  });

  it("writes only the line that changed", () => {
    expect(edit(FILE, service("web", { port: "20107" }))).toBe(FILE.replace("20106", "20107"));
    expect(edit(FILE, service("api", { port: "20108" }))).toBe(FILE.replace("20105", "20108"));
  });

  it("adds a row after the others and removes only the one deleted", () => {
    const added = edit(FILE, (form) => ({
      profiles: [...form.profiles, { key: "front", services: ["web"] }],
    }));
    expect(changedLines(FILE, added)).toEqual(["  front:", "    - web"]);
    const removed = edit(FILE, (form) => ({ actions: form.actions.filter((a) => a.key !== "deploy") }));
    expect(changedLines(FILE, removed)).toEqual([]);
    expect(removed).toContain("# A place for the team's button");
    expect(removed).not.toContain("Only from main");
  });

  it("renames a row where it stands, with its comments", () => {
    const out = edit(FILE, (form) => ({
      actions: form.actions.map((a) => (a.key === "deploy" ? { ...a, key: "ship" } : a)),
      profiles: form.profiles.map((p) => (p.key === "backend" ? { ...p, key: "no-browser" } : p)),
    }));
    expect(out).toBe(FILE.replace("  deploy:", "  ship:").replace("  backend:", "  no-browser:"));
  });

  it("still says the same when an edit takes away an anchor others use", () => {
    const file = "services:\n  api:\n    cmd: serve\n    env: &shared\n      A: x\n  web:\n    cmd: web\n    env: *shared\n";
    const out = YAML.parse(edit(file, (form) => ({ services: form.services.filter((s) => s.key !== "api") })));
    expect(out).toEqual({ services: { web: { cmd: "web", env: { A: "x" } } } });
  });

  it("doesn't give a new service what an old one of that name had", () => {
    const out = YAML.parse(
      edit(FILE, (form) => ({
        services: [
          ...form.services.map((s) => (s.key === "web" ? { ...s, key: "site" } : s)),
          { id: "new-service", key: "web", cmd: "serve", cwd: "", port: "", env: [] },
        ],
      })),
    );
    expect(out.services.web).toBe("serve");
    expect(out.services.site.dependsOn).toEqual(["api"]);
  });
});

describe("values the form reads as text", () => {
  const file = "services:\n  api:\n    cmd: serve\n    env:\n      N: 4\n      V: 1.10\n      Z: 0755\n      ON: true\n      NONE:\n";

  it("keeps an unquoted variable as it's written, and saves it as text", () => {
    const [api] = parseYaml(file).services;
    expect(api.env).toEqual([["N", "4"], ["V", "1.10"], ["Z", "0755"], ["ON", "true"], ["NONE", ""]]);
    const out = YAML.parse(edit(file, service("api", { port: "4000" })));
    expect(out.services.api.env).toEqual({ N: "4", V: "1.10", Z: "0755", ON: "true", NONE: "" });
  });

  it("opens an entry that has nothing under it", () => {
    const empty = "services:\n  api:\n  web: npm run dev\nactions:\n  test:\nterminals:\n  shell:\n";
    const form = parseYaml(empty);
    expect(form.services[0]).toMatchObject({ key: "api", cmd: "", env: [] });
    expect(edit(empty, () => ({ name: "app" }))).toContain("  api:\n");
  });
});

describe("a service's name elsewhere in the file", () => {
  it("follows a rename into profiles and dependencies", () => {
    const out = YAML.parse(edit(FILE, service("api", { key: "backend" })));
    expect(out.services.web.dependsOn).toEqual(["backend"]);
    expect(out.profiles).toEqual({ full: ["backend", "web"], backend: ["backend"] });
  });

  it("follows two services that swap names", () => {
    const out = YAML.parse(
      edit(FILE, (form) => ({
        services: form.services.map((s) => ({ ...s, key: s.key === "api" ? "web" : "api" })),
      })),
    );
    expect(out.services.api.dependsOn).toEqual(["web"]);
    expect(out.services.api.cmd).toBe("node web.js");
    expect(out.profiles).toEqual({ full: ["web", "api"], backend: ["web"] });
  });

  it("isn't confused by the names typed on the way", () => {
    let form = parseYaml(FILE);
    for (const key of ["", "w", "we", "web", "web-api"]) {
      form = { ...form, services: form.services.map((s) => (s.id === "api" ? { ...s, key } : s)) };
      serializeToYaml(form, FILE);
    }
    const out = YAML.parse(serializeToYaml(form, FILE));
    expect(out.services.web.dependsOn).toEqual(["web-api"]);
    expect(out.profiles).toEqual({ full: ["web-api", "web"], backend: ["web-api"] });
  });

  it("goes with a service that's deleted, and stays for one another file defines", () => {
    const file = FILE.replace("full: [api, web]", "full: [api, web, worker]");
    const out = YAML.parse(edit(file, (form) => ({ services: form.services.filter((s) => s.key !== "api") })));
    expect(out.services.web.dependsOn).toEqual([]);
    expect(out.profiles).toEqual({ full: ["web", "worker"], backend: [] });
  });
});
