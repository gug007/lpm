import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/globals.css", "utf8");
const accents = (block: string) => [...block.matchAll(/--accent-(\w+)-text:/g)].map((m) => m[1]).sort();

describe("what's drawn on the terminal background", () => {
  it("has a colour of its own for every accent text", () => {
    const root = css.slice(css.indexOf(":root"), css.indexOf('[data-theme="dark"]'));
    const surface = /\.conversation-surface,\s+\.composer-terminal-surface(?:,\s+\.[\w-]+)* \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(accents(root).length).toBeGreaterThan(0);
    expect(accents(surface)).toEqual(accents(root));
  });

  it.each([
    "ComposerAgentBanner",
    "ComposerAskBanner",
    "ComposerContextRing",
    "ComposerQueue",
    "BranchCiPill",
    "conversation/ContextRing",
  ])("%s takes its text and fills from the terminal's theme", (name) => {
    expect(readFileSync(`src/components/${name}.tsx`, "utf8")).not.toMatch(/var\(--(text|bg)-/);
  });
});
