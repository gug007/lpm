import { readLocalJson, writeLocalJson } from "./localJson";
import { plural } from "./projectArchive";

/** What the restart did to the work running then (updatenote.rs). */
export interface RestartOutcome {
  kept: number;
  stopped: number;
  ended: number;
  actions: number;
}

/** The update lpm came back from. */
export interface UpdateNote {
  from: string;
  to: string;
  restart?: RestartOutcome;
}

const KEY = "lpm:update-note:v1";
const NOTHING: RestartOutcome = { kept: 0, stopped: 0, ended: 0, actions: 0 };

/** "3 agents kept running · 1 agent stopped mid-task"; empty when nothing ran. */
export function restartSummary(restart: RestartOutcome | undefined): string {
  if (!restart) return "";
  return [
    restart.kept > 0 && `${plural(restart.kept, "agent")} kept running`,
    restart.stopped > 0 && `${plural(restart.stopped, "agent")} stopped mid-task`,
    restart.ended > 0 && `${plural(restart.ended, "terminal")} ended`,
    restart.actions > 0 && `${plural(restart.actions, "action")} stopped`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function restartStoppedWork(restart: RestartOutcome | undefined): boolean {
  return !!restart && restart.stopped + restart.ended + restart.actions > 0;
}

/** Two updates with nobody there to read about the first: one note, from the
 *  version last read about, with all that stopped on the way. The same update
 *  told again adds nothing. */
export function joinNotes(unread: UpdateNote | null, note: UpdateNote): UpdateNote {
  if (!unread || unread.from === note.to) return note;
  if (unread.to === note.to) return unread;
  if (!unread.restart) return { ...note, from: unread.from };
  const last = note.restart ?? NOTHING;
  return {
    from: unread.from,
    to: note.to,
    restart: {
      kept: last.kept,
      stopped: unread.restart.stopped + last.stopped,
      ended: unread.restart.ended + last.ended,
      actions: unread.restart.actions + last.actions,
    },
  };
}

const isNote = (v: unknown): v is UpdateNote =>
  typeof v === "object" && v !== null && typeof (v as UpdateNote).from === "string" && typeof (v as UpdateNote).to === "string";

/** The note nobody has read or closed yet, which a quit or another update
 *  doesn't lose. */
export function unreadUpdateNote(): UpdateNote | null {
  return readLocalJson<UpdateNote | null>(KEY, (v) => (isNote(v) ? v : undefined), null);
}

export function keepUpdateNote(note: UpdateNote): void {
  writeLocalJson(KEY, note);
}

export function dropUpdateNote(): void {
  writeLocalJson(KEY, null);
}
