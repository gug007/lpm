import { useEffect } from "react";
import { create } from "zustand";
import {
  ConvertSkill,
  CreateLpmCommandFolder,
  DeleteLpmCommand,
  DeleteLpmCommandFolder,
  ExpandLpmCommand,
  ImportLpmCommands,
  ListLpmCommands,
  MoveOtherSkill,
  RecordSlashCommand,
  RenameLpmCommandFolder,
  SaveLpmCommand,
  ShareOtherSkill,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { AICLI } from "../types";
import { foldsReader } from "./skillFolds";
import type {
  CommandInput,
  CommandRef,
  CommandScope,
  ExpandedCommand,
  LpmCommandLists,
} from "../lpmCommands";

// Each project's lpm command lists (its own and the global one), keyed by the
// project name the composer and the Commands tab already have; the global
// Terminals pass their reserved name and get no project list. A list is read
// again when a change to it is announced, so the menu never offers a command
// a phone or another window just removed.

interface LpmCommandsState {
  byProject: Record<string, LpmCommandLists>;
  // Why a project's lists couldn't be read, while there are none to show; gone
  // once another read starts.
  failed: Record<string, string>;
  load: (project: string) => Promise<LpmCommandLists | null>;
}

// How long a read stands in for the files when the composer comes back into
// focus; a change made through lpm announces itself sooner than that.
const FRESH_MS = 30_000;

const inFlight = new Map<string, Promise<LpmCommandLists | null>>();
const readAt = new Map<string, number>();
// What each project's lists last read as, so an unchanged read keeps the same
// object and the menus built from it don't render again.
const readAs = new Map<string, string>();

// Reads and changes in the order they started and changes landed, so an answer
// that arrives late never replaces a newer one: a read counts from its start, a
// change from the moment it lands, when it's newer than every read under way.
let turn = 0;
const shownFrom = new Map<string, number>();
const changedFrom = new Map<string, number>();
// Projects announced as changed while a read that may predate it was under way.
const again = new Set<string>();

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const { [key]: _, ...rest } = record;
  return rest;
}

function show(project: string, lists: LpmCommandLists) {
  readAt.set(project, Date.now());
  const text = JSON.stringify(lists);
  const same = readAs.get(project) === text;
  readAs.set(project, text);
  useLpmCommandsStore.setState((s) => ({
    byProject: same ? s.byProject : { ...s.byProject, [project]: lists },
    failed: without(s.failed, project),
  }));
}

export const useLpmCommandsStore = create<LpmCommandsState>((set, get) => ({
  byProject: {},
  failed: {},
  load: (project) => {
    const pending = inFlight.get(project);
    if (pending) return pending;
    const started = ++turn;
    const outOfDate = () => started < (shownFrom.get(project) ?? 0);
    const takeFolds = foldsReader(project);
    set((s) => ({ failed: without(s.failed, project) }));
    const run = (ListLpmCommands(project) as Promise<LpmCommandLists>)
      .then((lists) => {
        if (outOfDate()) return get().byProject[project] ?? null;
        shownFrom.set(project, started);
        takeFolds(lists.folds);
        show(project, lists);
        return lists;
      })
      .catch((err) => {
        if (!outOfDate() && !get().byProject[project]) {
          set((s) => ({ failed: { ...s.failed, [project]: String(err).replace(/^Error:\s*/, "") } }));
        }
        return null;
      })
      .finally(() => {
        inFlight.delete(project);
        if (again.delete(project)) void get().load(project);
      });
    inFlight.set(project, run);
    return run;
  },
}));

// The lists a change answers with; one that started before a change already
// shown landed too late to be the newest.
function showChanged(project: string, started: number, lists: LpmCommandLists) {
  if (started < (changedFrom.get(project) ?? 0)) return;
  changedFrom.set(project, started);
  shownFrom.set(project, ++turn);
  show(project, lists);
}

// The lists for `project`, read when first asked for and when `active` turns
// on again (the composer gaining focus) after a while, so files edited by hand
// show up.
export function useLpmCommandLists(project: string, active = true): LpmCommandLists | null {
  const lists = useLpmCommandsStore((s) => s.byProject[project] ?? null);
  useEffect(() => {
    if (active && Date.now() - (readAt.get(project) ?? 0) > FRESH_MS) {
      void useLpmCommandsStore.getState().load(project);
    }
  }, [project, active]);
  return lists;
}

// Why `project`'s lists couldn't be read, or null while they're there or being read.
export function useLpmCommandsFailure(project: string): string | null {
  return useLpmCommandsStore((s) => s.failed[project] ?? null);
}

function reread(project: string) {
  if (inFlight.has(project)) again.add(project);
  else void useLpmCommandsStore.getState().load(project);
}

// The event names the project whose own list changed, or "" (a paired Mac's
// arrives prefixed, ending "-") for the global list every project shows. News of
// a project whose read failed means its computer answers again.
function refresh(project: unknown) {
  const { byProject, failed } = useLpmCommandsStore.getState();
  const known = new Set([...Object.keys(byProject), ...Object.keys(failed)]);
  if (typeof project === "string" && known.has(project)) reread(project);
  else known.forEach(reread);
}

const offChanged = EventsOn("lpm-commands-changed", refresh);

// Skills changed outside these lists, in Agent setup.
export function reloadLpmCommands() {
  refresh("");
}

import.meta.hot?.dispose(() => {
  if (typeof offChanged === "function") offChanged();
});

async function apply(project: string, call: Promise<unknown>): Promise<LpmCommandLists> {
  const started = ++turn;
  const takeFolds = foldsReader(project);
  const lists = (await call) as LpmCommandLists;
  takeFolds(lists.folds);
  showChanged(project, started, lists);
  return lists;
}

export function saveLpmCommand(project: string, command: CommandInput, previous: CommandRef | null) {
  return apply(project, SaveLpmCommand(project, command, previous));
}

export function deleteLpmCommand(project: string, target: CommandRef) {
  return apply(project, DeleteLpmCommand(project, target));
}

export function createLpmCommandFolder(project: string, scope: CommandScope, name: string) {
  return apply(project, CreateLpmCommandFolder(project, scope, name));
}

export function renameLpmCommandFolder(project: string, scope: CommandScope, name: string, newName: string) {
  return apply(project, RenameLpmCommandFolder(project, scope, name, newName));
}

export function deleteLpmCommandFolder(project: string, scope: CommandScope, name: string) {
  return apply(project, DeleteLpmCommandFolder(project, scope, name));
}

export function moveOtherSkill(
  project: string,
  scope: CommandScope,
  name: string,
  folder: string | null,
  root = false,
) {
  return apply(project, MoveOtherSkill(project, scope, name, folder, root));
}

export function convertSkill(project: string, scope: CommandScope, name: string, toLpm: boolean) {
  return apply(project, ConvertSkill(project, scope, name, toLpm));
}

export function shareOtherSkill(project: string, name: string, shared: boolean) {
  return apply(project, ShareOtherSkill(project, name, shared));
}

export async function importLpmCommands(project: string, scope: CommandScope): Promise<number> {
  const started = ++turn;
  const result = (await ImportLpmCommands(project, scope)) as { imported: number; list: LpmCommandLists };
  showChanged(project, started, result.list);
  return result.imported;
}

export function expandLpmCommand(
  project: string,
  name: string,
  args: string,
  cli?: AICLI,
): Promise<ExpandedCommand> {
  return ExpandLpmCommand(project, name, args, cli) as Promise<ExpandedCommand>;
}

// Only ever orders the `/` menu, so a computer on an older lpm saying no is fine.
export function recordSlashCommand(project: string, name: string): void {
  (RecordSlashCommand(project, name) as Promise<void>).catch(() => {});
}
