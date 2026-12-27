import YAML from "yaml";
import { describe, expect, it } from "vitest";
import { configLosses, groupLosses, withKept } from "./configLosses";

const CURRENT = `name: shop
root: ~/shop
claudeAccount: work
services:
  web: npm run dev
  api:
    cmd: bin/api
    env:
      MODE: dev
      TOKEN: op://Dev/token
      URL: postgres://localhost
  worker: npm run worker
actions:
  deploy:
    label: Deploy
    actions:
      prod: ./deploy.sh prod
      staging:
        cmd: ./deploy.sh staging
        env: { REGION: eu }
  # Fills the dev database.
  seed: npm run seed
  test: npm test
profiles:
  front: [web]
  full: [web, api, worker]
`;

const GENERATED = `name: shop
root: ~/shop
services:
  web: npm run dev
  api: bin/api
actions:
  deploy:
    actions:
      staging: ./deploy.sh staging
  test: npm test
  lint: npm run lint
`;

const kept = (generated: string, current: string) => withKept(generated, current, configLosses(current, generated)!);

describe("configLosses", () => {
  it("names all that goes, variables with what they belong to", () => {
    expect(groupLosses(configLosses(CURRENT, GENERATED)!)).toEqual([
      { count: "1 service", owner: undefined, names: "worker" },
      { count: "2 actions", owner: undefined, names: "deploy › prod, seed" },
      { count: "3 variables", owner: "api", names: "MODE, TOKEN, URL" },
      { count: "1 variable", owner: "deploy › staging", names: "REGION" },
      { count: "2 profiles", owner: undefined, names: "front, full" },
      { count: "1 other setting", owner: undefined, names: "claudeAccount" },
    ]);
  });

  it("shortens a long list", () => {
    const current = `actions: {a: x, b: x, c: x, d: x, e: x, f: x}`;
    expect(groupLosses(configLosses(current, "")!)).toEqual([{ count: "6 actions", owner: undefined, names: "a, b, c, d and 2 more" }]);
  });

  it("finds nothing lost in a config that only adds and changes", () => {
    expect(configLosses(CURRENT, CURRENT.replace("bin/api", "bin/api --watch") + "terminals: {repl: node}\n")).toEqual([]);
    expect(configLosses("", GENERATED)).toEqual([]);
    expect(configLosses("actions:\n", "")).toEqual([]);
  });

  it("is null when either side isn't YAML", () => {
    expect(configLosses("a: [", GENERATED)).toBeNull();
    expect(configLosses(CURRENT, "a: [")).toBeNull();
  });
});

describe("withKept", () => {
  it("puts everything back where it stood, comments and all", () => {
    const merged = kept(GENERATED, CURRENT);
    expect(configLosses(CURRENT, merged)).toEqual([]);
    const { actions, services, ...rest } = YAML.parse(merged);
    expect(Object.keys(YAML.parse(merged))).toEqual(["name", "root", "claudeAccount", "services", "actions", "profiles"]);
    expect(services).toEqual(YAML.parse(CURRENT).services);
    expect(Object.keys(actions)).toEqual(["deploy", "seed", "test", "lint"]);
    expect(Object.keys(actions.deploy.actions)).toEqual(["prod", "staging"]);
    expect(actions.deploy.actions.staging).toEqual({ cmd: "./deploy.sh staging", env: { REGION: "eu" } });
    expect(rest.profiles).toEqual({ front: ["web"], full: ["web", "api", "worker"] });
    expect(merged).toContain("# Fills the dev database.\n  seed: npm run seed");
  });

  it("keeps a long command on its line", () => {
    const report = `  report: node report.js --from 2026-01-01 --columns date,customer,amount,status --sort amount --limit 50\n`;
    const generated = "name: shop\nprofiles:\n  full: [api, web]\nactions:\n  lint: eslint .\n";
    expect(kept(generated, `actions:\n  lint: eslint\n${report}`)).toBe(generated + report);
  });

  it("makes the section when the generated config has none", () => {
    expect(YAML.parse(kept("name: shop\n", "terminals:\n  repl: node\n"))).toEqual({ name: "shop", terminals: { repl: "node" } });
    expect(YAML.parse(kept("", "terminals:\n  repl: node\n"))).toEqual({ terminals: { repl: "node" } });
  });

  it("resolves what leans on an anchor", () => {
    const current = "shared: &env\n  NODE_ENV: test\nactions:\n  seed:\n    cmd: npm run seed\n    env: *env\n  lint: { cmd: eslint, env: *env }\n";
    const merged = YAML.parse(kept("actions:\n  lint: eslint .\n", current));
    expect(merged.actions.seed).toEqual({ cmd: "npm run seed", env: { NODE_ENV: "test" } });
    expect(merged.actions.lint).toEqual({ cmd: "eslint .", env: { NODE_ENV: "test" } });
  });
});
