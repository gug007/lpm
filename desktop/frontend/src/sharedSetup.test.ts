import { expect, it } from "vitest";
import YAML from "yaml";
import { sharedSetup } from "./sharedSetup";

const OWN = `# my own notes
name: shop
root: ~/code/shop
claudeAccount: work
services:
  web: pnpm dev
  api:
    cmd: bin/api
    port: 3001
    env:
      # the old one was s3cret
      MODE: dev
      TOKEN: op://Dev/token
      DB: keychain://shop/DB
      PORT: 3001
actions:
  # Ships it.
  deploy:
    label: Deploy
    actions:
      prod: { cmd: ./deploy.sh prod, env: { KEY: s3cret } }
terminals: {}
profiles:
  full: [web, api]
`;

it("copies the services, actions and profiles, and names the variables it leaves out", () => {
  const { yaml, leftOut } = sharedSetup(OWN)!;
  expect(YAML.parse(yaml)).toEqual({
    services: { web: "pnpm dev", api: { cmd: "bin/api", port: 3001, env: { TOKEN: "op://Dev/token", DB: "keychain://shop/DB" } } },
    actions: { deploy: { label: "Deploy", actions: { prod: { cmd: "./deploy.sh prod" } } } },
    profiles: { full: ["web", "api"] },
  });
  expect(yaml.startsWith("services:\n  web: pnpm dev\n")).toBe(true);
  expect(yaml).toContain("# Ships it.\n  deploy:");
  expect(yaml).not.toMatch(/s3cret|my own notes/);
  expect(leftOut).toEqual([
    { owner: "api", names: ["MODE", "PORT"] },
    { owner: "deploy › prod", names: ["KEY"] },
  ]);
});

it("copies what an anchor elsewhere stands for", () => {
  const { yaml, leftOut } = sharedSetup("env: &e { TOKEN: op://Dev/t, KEY: s3cret }\nservices:\n  api: { cmd: a, env: *e }\n")!;
  expect(YAML.parse(yaml)).toEqual({ services: { api: { cmd: "a", env: { TOKEN: "op://Dev/t" } } } });
  expect(leftOut).toEqual([{ owner: "api", names: ["KEY"] }]);
});

it("leaves out values merged in from an anchor", () => {
  const { yaml, leftOut } = sharedSetup("base: &b { env: { KEY: s3cret } }\nservices:\n  api: { <<: *b, cmd: a }\n")!;
  expect(yaml).not.toContain("s3cret");
  expect(YAML.parse(yaml)).toEqual({ services: { api: { cmd: "a" } } });
  expect(leftOut).toEqual([{ owner: "api", names: ["KEY"] }]);
});

it("has nothing to copy from a config without them, or one that can't be read", () => {
  for (const own of ["", "name: shop\nroot: ~/shop\n", "services:\nactions: {}\n", "services: ["]) expect(sharedSetup(own)).toBeNull();
});
