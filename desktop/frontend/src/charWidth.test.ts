import { describe, expect, it } from "vitest";
import widthTable from "../src-tauri/src/termwidth.rs?raw";
import { charWidth, textWidth } from "./charWidth";

/** The runs of characters `name` lists in the Mac's own terminal. */
function runs(name: string): Set<number> {
  const edges = widthTable.match(new RegExp(`const ${name}: .*?= \\[([^\\]]*)\\]`, "s"))![1].match(/0x\w+/g)!.map(Number);
  const chars = new Set<number>();
  for (let i = 0; i < edges.length; i += 2) for (let cp = edges[i]; cp <= edges[i + 1]; cp++) chars.add(cp);
  return chars;
}

describe("charWidth", () => {
  it("is the width the Mac's own terminal draws every character at", () => {
    const zero = runs("ZERO");
    const wide = runs("WIDE");
    const differ: string[] = [];
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (charWidth(cp) !== (zero.has(cp) ? 0 : wide.has(cp) ? 2 : 1)) differ.push(cp.toString(16));
    }
    expect(differ).toEqual([]);
  });

  it("counts marks as no column of their own and emoji as two", () => {
    expect(textWidth("Cafe\u0301")).toBe(4);
    expect(textWidth("ที่สุด")).toBe(3);
    expect(textWidth("ठीक करें")).toBe(6);
    expect(textWidth("שָׁלוֹם")).toBe(4);
    expect(textWidth("✅ 🚀 ⚠\ufe0f")).toBe(7);
    expect(textWidth("🇩🇪 👍🏽")).toBe(7);
    expect(textWidth("soft\u00adhyphen")).toBe(10);
  });
});
