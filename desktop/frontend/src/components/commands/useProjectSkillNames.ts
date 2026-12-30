import { useEffect, useState } from "react";
import { ListLpmCommands } from "../../../bridge/commands";
import type { LpmCommandLists } from "../../lpmCommands";
import { useLpmCommandsStore } from "../../store/lpmCommands";
import { namesTaken } from "./skillCopy";

const AT_ONCE = 4;

type Names = Record<string, ReadonlySet<string> | undefined>;

/** The skill names each of `projects` uses: each list is read once, a few at a
 *  time, since one may be on another computer. Only the names are kept, since the
 *  store reads every list it holds again at each change to the Global one. */
export function useProjectSkillNames(projects: readonly string[]): Names {
  const [names, setNames] = useState<Names>({});

  useEffect(() => {
    const waiting = [...projects];
    let gone = false;
    const next = async (): Promise<void> => {
      const project = gone ? undefined : waiting.shift();
      if (project === undefined) return;
      const lists =
        useLpmCommandsStore.getState().byProject[project] ??
        (await (ListLpmCommands(project) as Promise<LpmCommandLists>).catch(() => null));
      if (lists && !gone) setNames((read) => ({ ...read, [project]: namesTaken(lists, "project") }));
      return next();
    };
    for (let i = 0; i < AT_ONCE; i++) void next();
    return () => {
      gone = true;
    };
  }, [projects]);

  return names;
}
