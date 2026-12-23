import { test } from "node:test";
import assert from "node:assert/strict";
import { isColorReport } from "../public/replies.js";

test("xterm.js's own answer about each kind of color is told apart", () => {
  for (const color of ["10", "11", "12", "4;1", "4;255"]) {
    assert.equal(isColorReport(`\x1b]${color};rgb:2b2b/2b2b/2b2b\x1b\\`), true, color);
  }
});

test("what a person types, pastes and clicks still goes to the host", () => {
  for (const input of ["h", "\r", "\x1b", "\x03", "\x1b[A", "\x1b[<0;3;2M", "]11;rgb:2b2b/2b2b/2b2b", "\x1b[200~]11;rgb:\x1b[201~"]) {
    assert.equal(isColorReport(input), false, JSON.stringify(input));
  }
});
