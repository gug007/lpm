import type { Terminal } from "@xterm/xterm";
import { EventsOn } from "../../../bridge/runtime";

/** Keeps `term` at the size the phone or a connected computer gives its PTY,
 *  unless this pane is the one sizing it (`drives`). A pane under its chat or
 *  in a back tab sizes nothing, and drawn at the wrong size its screen no longer
 *  shows what the program drew, so the chat can't read a question off it. */
export function followPtySize(term: Terminal, terminalId: string, drives: () => boolean): () => void {
  return EventsOn(`pty-size-${terminalId}`, ({ cols, rows }: { cols: number; rows: number }) => {
    if (!cols || !rows || drives() || (term.cols === cols && term.rows === rows)) return;
    try {
      term.resize(cols, rows);
    } catch {}
  });
}
