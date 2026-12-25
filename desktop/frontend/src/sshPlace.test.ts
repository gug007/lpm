import YAML from "yaml";
import { describe, expect, it } from "vitest";
import { movedPlace, portProblem, serverProblem, settled, type SshPlace } from "./sshPlace";
import { parseYaml, serializeToYaml } from "./visualConfigYaml";

const FILE = `# our staging box
name: web
ssh:
  # the alias in ~/.ssh/config
  host: staging
  user: deploy
  port: 2222
  key: ~/.ssh/id_ed25519
  jump: bastion # kept
  dir: /srv/web
services:
  shell: exec "$SHELL" -l
`;

const place = (yaml: string) => parseYaml(yaml).ssh as SshPlace;
const saved = (patch: Partial<SshPlace>, yaml = FILE) => {
  const form = parseYaml(yaml);
  return serializeToYaml({ ...form, ssh: { ...(form.ssh as SshPlace), ...patch } }, yaml);
};

describe("an SSH project's place in the config form", () => {
  it("reads the server, its port and key, and the folder", () => {
    expect(place(FILE)).toEqual({
      server: "deploy@staging",
      port: "2222",
      key: "~/.ssh/id_ed25519",
      dir: "/srv/web",
    });
  });

  it("leaves a file it didn't change exactly as it is", () => {
    expect(saved({})).toBe(FILE);
    const plain = "ssh:\n  host: '[::1]'\n  user: root\n";
    expect(serializeToYaml({ ...parseYaml(plain), name: "box" }, plain)).toBe(`${plain}name: box\n`);
  });

  it("changes only what was edited, with the comments, order and unknown keys", () => {
    expect(saved({ dir: "/srv/api" })).toBe(FILE.replace("/srv/web", "/srv/api"));
    expect(saved({ server: "root@prod" })).toBe(FILE.replace("host: staging", "host: prod").replace("deploy", "root"));
    expect(saved({ port: "22" })).toBe(FILE.replace("2222", "22"));
  });

  it("takes out a field left empty and never adds one", () => {
    expect(YAML.parse(saved({ port: "", key: "", dir: " " })).ssh).toEqual({
      host: "staging",
      user: "deploy",
      jump: "bastion",
    });
    const bare = "name: web\nssh:\n  host: staging\n  user: deploy\n";
    expect(saved({ server: "deploy@prod" }, bare)).toBe(bare.replace("staging", "prod"));
  });

  it("keeps the file's server until the typed one is whole", () => {
    for (const server of ["", "staging", "deploy@", "deploy@a b"]) {
      expect(serverProblem(server)).toMatch(/^Not saved/);
      expect(saved({ server })).toBe(FILE);
    }
    expect(serverProblem("staging")).toContain("deploy@staging");
    expect(serverProblem("deploy@staging")).toBeNull();
  });

  it("keeps the file's port when the typed one can't be a port", () => {
    expect(portProblem("70000")).toMatch(/^Not saved/);
    expect(portProblem("")).toBeNull();
    expect(saved({ port: "70000" })).toBe(FILE);
  });

  it("takes a pasted ssh command apart", () => {
    const pasted = { server: "ssh -p 2200 -i ~/.ssh/ci ci@build", port: "2222", key: "", dir: "/srv" };
    expect(settled(pasted)).toEqual({ server: "ci@build", port: "2200", key: "~/.ssh/ci", dir: "/srv" });
    expect(YAML.parse(saved({ server: pasted.server })).ssh).toMatchObject({
      host: "build",
      user: "ci",
      port: 2200,
      key: "~/.ssh/ci",
    });
  });

  it("is only for a project that is on a server", () => {
    expect(parseYaml("root: ~/app\n").ssh).toBeNull();
    const half = "root: ~/app\nssh:\n  host: staging\n";
    expect(parseYaml(half).ssh).toBeNull();
    expect(serializeToYaml({ ...parseYaml(half), name: "a" }, half)).toBe(`${half}name: a\n`);
  });

  it("knows a move from a new way to sign in", () => {
    const at = place(FILE);
    expect(movedPlace(at, { ...at, key: "~/.ssh/other" })).toBe(false);
    expect(movedPlace({ ...at, port: "" }, { ...at, port: "22" })).toBe(false);
    expect(movedPlace(at, { ...at, server: "deploy@prod" })).toBe(true);
    expect(movedPlace(at, { ...at, dir: "" })).toBe(true);
  });
});
