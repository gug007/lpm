const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { parseCli, sourceOf } = require("../cli");

test("a take records the real app unless the flags or lesson.json say demo", () => {
  assert.strictEqual(sourceOf({}, {}), "app");
  assert.strictEqual(sourceOf({}, { source: "demo" }), "demo");
  assert.strictEqual(sourceOf({ app: true }, { source: "demo" }), "app");
  assert.strictEqual(sourceOf({ demo: true }, {}), "demo");
});

test("take.sh reads the source of a lesson folder", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cli-source-"));
  try {
    const cli = path.join(__dirname, "..", "cli.js");
    const source = (...flags) => execFileSync(process.execPath, [cli, "source", dir, ...flags], { encoding: "utf8" }).trim();
    assert.strictEqual(source(), "app");
    fs.writeFileSync(path.join(dir, "lesson.json"), JSON.stringify({ source: "demo" }));
    assert.strictEqual(source(), "demo");
    assert.strictEqual(source("--app"), "app");
    assert.strictEqual(source("--no-audio"), "demo");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("--demo is a flag both makers accept", () => {
  assert.strictEqual(parseCli(["x", "--demo"], { script: "make.js" }).o.demo, true);
});
