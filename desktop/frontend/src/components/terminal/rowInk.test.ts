// @vitest-environment happy-dom
import { Terminal } from "@xterm/xterm";
import { expect, it } from "vitest";
import { rowInk } from "./rowInk";

async function drawn(rows: string[]) {
  const term = new Terminal({ cols: 80, rows: 6, allowProposedApi: true });
  await new Promise<void>((done) => term.write(rows.join("\r\n"), done));
  return rowInk(term, 80);
}

const GREY = "\x1b[38;5;246m";

it("finds a row whether or not the highlight's marker is on it", async () => {
  const ink = await drawn([`❯ ${GREY}1.\x1b[39m Yes`, `  ${GREY}2.\x1b[39m No`]);
  expect(ink("  1. Yes", 2)).toBeDefined();
  expect(ink("  1. Yes", 2)).toBe(ink("❯ 2. No", 2));
});

it("finds it when the answer has an arrow of its own", async () => {
  const ink = await drawn([`❯ ${GREY}1.\x1b[39m Copy a > b`, `  ${GREY}2.\x1b[39m Move a > b`]);
  expect(ink("  1. Copy a > b", 2)).toBeDefined();
  expect(ink("❯ 2. Move a > b", 2)).toBe(ink("  1. Copy a > b", 2));
});
