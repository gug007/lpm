import { plural } from "../projectArchive";
import type { ConversationItem } from "../conversation/types";

// Undoing an agent's turn from the files lpm saved as it started and ended
// (agent_checkpoint_restore.rs), and what the dialog that asks first says.

/** A turn the tab's agent took that lpm can undo. */
export interface TurnCheckpoint {
  id: string;
  /** Epoch ms the turn started. */
  at: number;
  /** Files it changed; absent while it runs. */
  files?: number;
}

/** What undoing a turn would do. */
export interface UndoPlan {
  files: number;
  /** Its changes can be taken back alone; otherwise only every file going back to before the turn can. */
  applies: boolean;
  /** Turns since that changed files too. */
  later: number;
  /** Commits were made since. */
  headMoved: boolean;
  /** Another tab's agent has worked in the folder since. */
  others: boolean;
  /** lpm keeps every one of the paths asked about. */
  covered: boolean;
}

export interface Undone {
  /** The copy from just before, which puts the files back. */
  undo?: string;
}

/** A finished turn lpm can undo: its checkpoint and its prompt's first line. */
export interface TurnUndo {
  checkpoint: string;
  prompt: string;
}

/** A turn to undo, in the tab it ran in. */
export interface UndoTarget {
  projectName: string;
  terminalId: string;
  checkpoint: string;
  prompt?: string;
}

const QUOTED = 60;

export function firstLine(text: string): string {
  const line = text.trim().split("\n", 1)[0].trim();
  return line.length > QUOTED ? `${line.slice(0, QUOTED - 1).trimEnd()}…` : line;
}

/** The undo a turn starting at `item` offers, when lpm saved the files before it. */
export function turnUndoOf(item: ConversationItem | undefined): TurnUndo | undefined {
  return item?.kind === "prompt" && item.checkpoint
    ? { checkpoint: item.checkpoint, prompt: firstLine(item.text) }
    : undefined;
}

export const WAIT_FOR_AGENT = "Wait for the agent to finish";

/** A turn in the list to pick from: what it changed. */
export const turnLabel = ({ files }: TurnCheckpoint) => (files === undefined ? "Still working" : plural(files, "file"));

export const undoTitle = (plan: UndoPlan) => (plan.applies ? "Undo this turn?" : "Rewind files to before this turn?");

export const undoConfirm = (plan: UndoPlan) => (plan.applies ? "Undo turn" : "Rewind files");

const before = (prompt?: string) => (prompt ? `before “${prompt}”` : "before this turn");

/** What the dialog says, a sentence or two to a line. */
export function undoText(plan: UndoPlan, prompt?: string): string[] {
  const lines = plan.applies
    ? [`Files go back to how they were ${before(prompt)}. lpm keeps a copy, so you can bring it back.`]
    : [
        `Files this turn changed were changed again since, so it can't be undone alone. Every file goes back to how it was ${before(prompt)}. lpm keeps a copy, so you can bring it back.`,
      ];
  if (!plan.applies && plan.later > 0) {
    lines.push(
      plan.later === 1
        ? "1 later turn changed files too. Its changes go as well."
        : `${plural(plan.later, "later turn")} changed files too. Their changes go as well.`,
    );
  }
  if (plan.others) {
    lines.push(`Another agent has worked in this folder since. ${plan.applies ? "Its changes stay." : "Its changes go too."}`);
  }
  if (plan.headMoved) lines.push("Commits made since stay on the branch.");
  return lines;
}

export const undoneLabel = (plan: UndoPlan) => (plan.applies ? "Turn undone" : "Files rewound");

/** For the composer, so an agent that remembers the turn knows its changes are gone. */
export const tellAgentText = (prompt: string) => `I undid the changes from the turn starting “${prompt}”.`;

export function messageOf(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
