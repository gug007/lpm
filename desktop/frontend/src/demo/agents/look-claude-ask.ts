import { BOLD, RESET, fg, hang } from "../ansi";
import type { Asking } from "./ask";
import type { AskLook } from "./look";

const SELECTED = (pick: (dark: string, light: string) => string) => fg(pick("#b1b9f9", "#5769f7"));

// Claude Code's AskUserQuestion: the question between two rules, its answers
// numbered with a ❯ on the selected one, then "Type something." (or what's
// written in it) and, under a rule of its own, "Chat about this".
export const claudeAsk: AskLook = {
  dialog({ ask, selected, typing }: Asking, c) {
    const p = c.palette;
    const edge = fg(p.faint);
    const rule = `${edge}${"─".repeat(c.cols)}${RESET}`;
    const row = (i: number, label: string, description?: string) => {
      const on = i === selected;
      const mark = on ? `${SELECTED(p.pick)}❯${RESET}` : " ";
      const tone = on ? SELECTED(p.pick) : "";
      const lines = hang(`${mark} ${tone}${i + 1}.${RESET} `, 5, [{ text: label, style: tone }], c.cols);
      if (description) lines.push(...hang("     ", 5, [{ text: description, style: fg(p.muted) }], c.cols));
      return lines;
    };
    const typed = ask.options.length;
    return [
      rule,
      ` ${fg(p.muted)}☐${RESET} ${BOLD}${ask.header}${RESET}`,
      "",
      ...hang("", 0, [{ text: ask.question, style: BOLD }], c.cols),
      "",
      ...ask.options.flatMap((option, i) => row(i, option.label, option.description)),
      ...row(typed, typing || "Type something."),
      rule,
      ...row(typed + 1, "Chat about this"),
      "",
      `${fg(p.muted)}Enter to select · ↑/↓ to navigate · Esc to cancel${RESET}`,
    ];
  },

  answered(question, answer, c) {
    const p = c.palette;
    if (answer === null) {
      return ["", `${fg(p.muted)}⏺${RESET} User declined to answer questions`];
    }
    return [
      "",
      `${fg(p.green)}⏺${RESET} User answered Claude's questions:`,
      ...hang(`  ${fg(p.muted)}⎿${RESET}  · `, 7, [{ text: `${question} → ${answer}` }], c.cols),
    ];
  },
};
