import { expect, it } from "vitest";
import { readFileChanges } from "./commitParts";
import { tickedRows } from "./tickedRows";

const diff = [
  "@@ -14,5 +14,6 @@ function plan() {",
  " a",
  "-old price",
  "+new price",
  "+trial",
  " b",
  "-c",
  "+C",
  " d",
  "@@ -40,3 +41,4 @@",
  " x",
  "+late",
  " y",
  " z",
].join("\n");
const file = readFileChanges({ stamp: "1", diff, parts: 3, modeChanged: false })!;
const lines = (ticked: number[]) =>
  tickedRows(file, new Set(ticked)).map((row) =>
    row.kind === "code" ? `${row.oldNo ?? ""}|${row.newNo ?? ""}|${row.type}|${row.text}` : row.kind,
  );

it("keeps all of it with every change ticked", () => {
  expect(tickedRows(file, new Set([0, 1, 2]))).toEqual(file.rows);
});

it("shows an unticked change as the last commit has it, and drops a hunk without one", () => {
  expect(lines([1])).toEqual(["hunk", "14|14|ctx|a", "15|15|ctx|old price", "16|16|ctx|b", "17||del|c", "|17|add|C", "18|18|ctx|d"]);
});

it("numbers the lines after an unticked change without its lines", () => {
  expect(lines([2])).toEqual(["hunk", "40|40|ctx|x", "|41|add|late", "41|42|ctx|y", "42|43|ctx|z"]);
});
