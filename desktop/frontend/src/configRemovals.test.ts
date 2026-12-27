import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { profilesLeft, removeRow, restoreRow, settleRemovals, shiftOpenRows, withoutRemoved, type FormWithRemovals } from "./configRemovals";
import { parseYaml, serializeToYaml } from "./visualConfigYaml";

const FILE = `services:
  web: pnpm dev
  api: {cmd: pnpm api, dependsOn: [worker], env: {MODE: dev}}
  worker: {cmd: pnpm worker, reuse: true}
profiles:
  front: [web]
  full: [worker, web, api]
`;
const start = (): FormWithRemovals => ({ form: parseYaml(FILE), removed: [] });
const text = ({ form, removed }: FormWithRemovals) => serializeToYaml(withoutRemoved(form, removed), FILE);
const names = ({ form }: FormWithRemovals) => form.services.map((s) => s.key);

describe("removed config rows", () => {
  it("bring everything back where it stood", () => {
    const gone = removeRow(start(), "services", 2, FILE);
    expect(YAML.parse(text(gone)).profiles.full).toEqual(["web", "api"]);
    expect(profilesLeft(gone.form, gone.removed[0])).toEqual(["full"]);
    expect(text(restoreRow(gone, gone.removed[0]))).toBe(FILE);
  });

  it("come back in any order", () => {
    let open = removeRow(start(), "services", 1, FILE);
    open = removeRow(open, "services", 0, FILE);
    open = removeRow(open, "services", 0, FILE);
    expect(open.removed.map((r) => [r.row.key, r.at])).toEqual([["web", 0], ["api", 0], ["worker", 0]]);
    open = restoreRow(open, open.removed[1]);
    expect(open.removed.map((r) => [r.row.key, r.at])).toEqual([["web", 0], ["worker", 1]]);
    open = restoreRow(open, open.removed[1]);
    open = restoreRow(open, open.removed[0]);
    expect(names(open)).toEqual(["web", "api", "worker"]);
    expect(text(open)).toBe(FILE);
  });

  it("put a service back into a profile that was renamed, or removed and brought back", () => {
    let open = removeRow(start(), "profiles", 1, FILE);
    open = removeRow(open, "services", 2, FILE);
    open = restoreRow(open, open.removed[0]);
    expect(YAML.parse(text(open)).profiles.full).toEqual(["web", "api"]);
    open = { ...open, form: { ...open.form, profiles: open.form.profiles.map((p) => (p.key === "full" ? { ...p, key: "all" } : p)) } };
    open = restoreRow(open, open.removed[0]);
    expect(YAML.parse(text(open)).profiles).toEqual({ front: ["web"], all: ["worker", "web", "api"] });
  });

  it("are settled by a save", () => {
    const gone = removeRow(start(), "services", 2, FILE);
    expect(settleRemovals(gone, FILE)).toBe(gone);
    const saved = settleRemovals(gone, text(gone));
    expect(saved.removed).toEqual([]);
    expect(saved.form.profiles[1].services).toEqual(["web", "api"]);
  });

  it("move the open rows after them", () => {
    const open = new Set(["services:0", "services:1", "services:2", "actions:2"]);
    expect([...shiftOpenRows(open, "services", 1, -1)]).toEqual(["services:0", "services:1", "actions:2"]);
    expect([...shiftOpenRows(open, "services", 1, 1)]).toEqual(["services:0", "services:2", "services:3", "actions:2"]);
  });
});
