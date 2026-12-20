import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListAgentCommands } from "../../bridge/commands";
import type { AICLI } from "../types";
import { filterSlashCommands, type SlashCommand } from "../slashCommands";
import { mergeSlashCommands, parseCommandRun, type LpmCommandLists } from "../lpmCommands";
import { recordSlashCommand, useLpmCommandLists } from "../store/lpmCommands";

const NONE: SlashCommand[] = [];

// Loads the slash commands for a CLI + cwd and exposes a client-side filter.
// The agent's own list is kept per (cli, cwd) for the hook's lifetime, so
// filtering as the user types never hits the backend; `refresh` reads it again
// behind the kept one, as the agent picks up a command added mid-session. A null
// `cli` (a terminal not running a known agent) yields an empty list, keeping the
// menu closed. With an `lpmProject` the list holds the user's lpm skills for that
// project too, read again each time the composer is focused.
export function useSlashCommands(cli: AICLI | null, cwd: string, active: boolean, lpmProject: string | null) {
  const [byKey, setByKey] = useState<Record<string, SlashCommand[]>>({});
  const reading = useRef(new Map<string, Promise<void>>());
  const lpmOn = cli !== null && lpmProject !== null;
  const lpmLists = useLpmCommandLists(lpmProject ?? "", active && lpmOn);

  const key = active && cli ? `${cli}\u0000${cwd}` : "";
  const agent = byKey[key] ?? NONE;

  const refresh = useCallback((): Promise<void> => {
    if (!key || !cli) return Promise.resolve();
    const pending = reading.current.get(key);
    if (pending) return pending;
    const run = (ListAgentCommands(cli, cwd) as Promise<SlashCommand[]>)
      .then((list) => setByKey((prev) => ({ ...prev, [key]: list })))
      .catch(() => {
        // The list already shown stays.
      })
      .finally(() => reading.current.delete(key));
    reading.current.set(key, run);
    return run;
  }, [key, cli, cwd]);

  const missing = key !== "" && !byKey[key];
  useEffect(() => {
    if (missing) void refresh();
  }, [missing, refresh]);

  const lists: LpmCommandLists | null = lpmOn ? lpmLists : null;
  const all = useMemo(() => (lists ? mergeSlashCommands(lists, agent) : agent), [lists, agent]);

  const filter = useCallback((frag: string) => filterSlashCommands(all, frag), [all]);

  // Whether a "/name" the user typed is a real command — drives the in-composer
  // blue highlight, so only recognized commands get colored. False when no CLI is
  // active, so callers don't need a separate guard.
  const isCommand = useCallback(
    (name: string) => cli !== null && all.some((c) => c.name === name),
    [all, cli],
  );

  // The argument-hint for a command (e.g. "[low|medium|high]"), or "" — shown as
  // ghost placeholder text in the composer once the command is followed by a space.
  const argumentHintFor = useCallback(
    (name: string) => all.find((c) => c.name === name)?.argumentHint ?? "",
    [all],
  );

  // Counts a sent message that runs one of the agent's commands, for the menu's
  // Most used. An lpm skill is counted when it expands.
  const noteSent = useCallback(
    (text: string) => {
      const name = parseCommandRun(text)?.name.toLowerCase();
      const row = name ? all.find((c) => c.name.toLowerCase() === name) : undefined;
      if (row && row.source !== "lpm" && lpmProject !== null) recordSlashCommand(lpmProject, row.name);
    },
    [all, lpmProject],
  );

  return { filter, isCommand, argumentHintFor, noteSent, refresh, lpmLists: lists };
}
