import { codexItemsFor } from "./codex-items";
import type { LineSeparator, PreviewLine } from "./line-segments";
import type { Scenario } from "./preview-scenarios";

const ACCENTS = ["text-emerald-300", "text-cyan-300", "text-zinc-400"];

export const CODEX_SEPARATOR: LineSeparator = { text: " · ", className: "text-zinc-600" };

export function codexLine(items: string[], useColors: boolean, scenario: Scenario): PreviewLine {
  const chosen = codexItemsFor(items);
  const texts = chosen.map((item) => scenario.codex[item.id] ?? item.sample);
  const segments = chosen
    .map((item, index) => ({
      id: item.id,
      text: texts[index],
      className: useColors ? ACCENTS[index % ACCENTS.length] : "text-zinc-400",
    }))
    .filter((segment) => segment.text);
  const hidden = chosen.filter((_, index) => !texts[index]).map((item) => item.label);
  return {
    segments,
    hidden,
    empty: hidden.length
      ? "Nothing to show yet. Codex fills these in as the session runs."
      : "Pick an item to build your status line.",
  };
}
