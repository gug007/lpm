import { useEffect, useState } from "react";
import { type Token, getLang, ensureLang, tokenizeLines } from "../highlight";
import type { DiffRow } from "./diffRows";

const NONE: ReadonlyMap<number, Token[]> = new Map();

// Colouring holds up the window while it runs, a second for every ten thousand
// lines or so. A diff past these stays plain.
const MAX_COLOURED_ROWS = 3_000;
const MAX_COLOURED_CHARS = 200_000;

export function tooLongToColour(rows: DiffRow[]): boolean {
  if (rows.length > MAX_COLOURED_ROWS) return true;
  let chars = 0;
  for (const row of rows) if (row.kind === "code") chars += row.text.length;
  return chars > MAX_COLOURED_CHARS;
}

// Each code row's colours, by its file's language. The lines before the change
// and the lines after it are each coloured as one file, so a line inside a
// comment or a string that opened above reads as one.
export async function highlightRows(rows: DiffRow[], filePath: string): Promise<Map<number, Token[]>> {
  const lang = getLang(filePath);
  if (!lang || !(await ensureLang(lang))) return new Map();

  const oldIdx: number[] = [];
  const oldCode: string[] = [];
  const newIdx: number[] = [];
  const newCode: string[] = [];

  rows.forEach((row, i) => {
    if (row.kind !== "code") return;
    if (row.type !== "add") {
      oldIdx.push(i);
      oldCode.push(row.text);
    }
    if (row.type !== "del") {
      newIdx.push(i);
      newCode.push(row.text);
    }
  });

  const result = new Map<number, Token[]>();
  const fill = async (idx: number[], code: string[]) => {
    if (code.length === 0) return;
    const tokens = await tokenizeLines(code.join("\n"), lang);
    tokens.forEach((t, i) => {
      if (i < idx.length) result.set(idx[i], t);
    });
  };
  await fill(oldIdx, oldCode);
  await fill(newIdx, newCode);
  return result;
}

/** `rows`' colours once `path`'s language loads, by row index: none until then,
 *  or for a file of no language known. Kept for `rows` as they are, so new rows
 *  never show the last ones' colours. */
export function useRowTokens(rows: DiffRow[], path: string | undefined): ReadonlyMap<number, Token[]> {
  const [read, setRead] = useState<{ rows: DiffRow[]; path: string; tokens: ReadonlyMap<number, Token[]> } | null>(null);
  useEffect(() => {
    if (!path || rows.length === 0 || tooLongToColour(rows)) return;
    let cancelled = false;
    highlightRows(rows, path)
      .then((tokens) => {
        if (!cancelled) setRead({ rows, path, tokens });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [rows, path]);
  return read && read.rows === rows && read.path === path ? read.tokens : NONE;
}
