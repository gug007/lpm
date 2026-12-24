import { useCallback, useEffect, useRef, useState } from "react";
import { GitLastTurn } from "../../../bridge/commands";
import { agentName } from "../../agentHandoff";
import { useGitChanged } from "../../hooks/useGitChanged";
import { MACHINE } from "../../machineWords";
import { peerLacks } from "../../peer/lacks";
import { isPeerRoot } from "../../peer/markers";
import { dayStamp } from "../../relativeTime";
import { AGENT_TURN_SAVED_EVENT, GIT_CHANGED_EVENT } from "../../types";
import { sameFiles, type ChangedFile } from "./useChangedFiles";

// The last turn an agent changed files in (last_turn.rs), as the saved copies
// from before and after it.
export interface LastTurn {
  base: string;
  head: string;
  at: number;
  agent: string;
  // Still going: `head` is the files now.
  running: boolean;
  files: ChangedFile[];
}

export type TurnChanges =
  | { status: "loading" }
  | { status: "ready"; turn: LastTurn | null }
  | { status: "error"; message: string };

export function turnCaption({ agent, at, running }: LastTurn): string {
  const whose = agent ? `${agentName(agent)}’s turn` : "The turn";
  return running ? `${whose}, still going` : `${whose}, ${dayStamp(at)}`;
}

const TURN_EVENTS = [GIT_CHANGED_EVENT, AGENT_TURN_SAVED_EVENT];

function sameTurn(a: TurnChanges, b: TurnChanges): boolean {
  if (a.status !== "ready" || b.status !== "ready") return false;
  const [x, y] = [a.turn, b.turn];
  if (!x || !y) return x === y;
  return x.base === y.base && x.head === y.head && x.running === y.running && sameFiles(x.files, y.files);
}

function failure(root: string, err: unknown): TurnChanges {
  const message = err instanceof Error ? err.message : String(err);
  const tooOld = isPeerRoot(root) && peerLacks("git_last_turn", err);
  return {
    status: "error",
    message: tooOld ? `Update lpm on ${MACHINE.otherMachine} to review its last turn from here.` : message,
  };
}

// Looked up as the changes rail shows, for its count, then as a turn ends or a
// commit lands. A turn still going is read again with each file it changes, but
// only while its scope is `shown`: every read goes over the whole folder.
export function useLastTurn(root: string, active: boolean, shown: boolean): TurnChanges {
  const [changes, setChanges] = useState<TurnChanges>({ status: "loading" });
  const loadedRef = useRef<string | null>(null);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const missedRef = useRef(false);
  const inflightRef = useRef(false);
  const againRef = useRef(false);

  const refresh = useCallback(async () => {
    loadedRef.current = root;
    missedRef.current = false;
    if (inflightRef.current) {
      againRef.current = true;
      return;
    }
    inflightRef.current = true;
    let next: TurnChanges;
    try {
      next = { status: "ready", turn: await GitLastTurn(root) };
    } catch (err) {
      next = failure(root, err);
    }
    inflightRef.current = false;
    setChanges((prev) => (sameTurn(prev, next) ? prev : next));
    if (againRef.current) {
      againRef.current = false;
      void refresh();
    }
  }, [root]);

  useEffect(() => {
    if (active && (loadedRef.current !== root || (shown && missedRef.current))) void refresh();
  }, [active, shown, root, refresh]);

  const onChanged = useCallback(
    (files: string[] | null) => {
      if (files?.length && !shownRef.current) missedRef.current = true;
      else void refresh();
    },
    [refresh],
  );
  useGitChanged(root, onChanged, active, { events: TURN_EVENTS });

  return changes;
}
