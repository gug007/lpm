import { useEffect, useRef, useState } from "react";
import { AllowCopyScripts, CopyScripts as ReadCopyScripts, SetCopyScripts } from "../../bridge/commands";
import type { CopyScripts } from "../copyScripts";
import { toast } from "../notifications/toast";

export interface CopyScriptsDraft {
  setup: string;
  cleanup: string;
}

export interface CopyScriptsForm {
  /** Null until read, or where there are none to set: an SSH project, or a
   *  machine whose lpm is older. */
  scripts: CopyScripts | null;
  draft: CopyScriptsDraft;
  edit: (patch: Partial<CopyScriptsDraft>) => void;
  /** Whether something typed isn't saved yet. */
  unsaved: () => boolean;
  /** Saves what was typed, and says whether everything is saved. */
  save: () => Promise<boolean>;
  allow: () => void;
}

const EMPTY: CopyScriptsDraft = { setup: "", cleanup: "" };
const draftOf = (s: CopyScripts): CopyScriptsDraft => ({ setup: s.setup.command, cleanup: s.cleanup.command });

/** The scripts `projectName`'s copies run, read when the dialog opens and saved
 *  to the original's config. Empty for a closed dialog. */
export function useCopyScripts(projectName: string): CopyScriptsForm {
  const [scripts, setScripts] = useState<CopyScripts | null>(null);
  const [draft, setDraft] = useState(EMPTY);
  const typed = useRef(EMPTY);
  const asked = useRef(EMPTY);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));

  const show = (next: CopyScripts) => {
    setScripts(next);
    asked.current = draftOf(next);
    typed.current = asked.current;
    setDraft(asked.current);
  };

  useEffect(() => {
    setScripts(null);
    typed.current = EMPTY;
    asked.current = EMPTY;
    saving.current = Promise.resolve(true);
    if (!projectName) return;
    let live = true;
    ReadCopyScripts(projectName)
      .then((next) => live && next && show(next))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [projectName]);

  const edit = (patch: Partial<CopyScriptsDraft>) => {
    typed.current = { ...typed.current, ...patch };
    setDraft(typed.current);
  };

  const unsaved = () =>
    typed.current.setup !== asked.current.setup || typed.current.cleanup !== asked.current.cleanup;

  const save = () => {
    if (!unsaved()) return saving.current;
    const { setup, cleanup } = (asked.current = typed.current);
    saving.current = saving.current
      .then(() => SetCopyScripts(projectName, setup, cleanup))
      .then((next) => {
        setScripts(next);
        return true;
      })
      .catch((err: unknown) => {
        asked.current = { setup: "\0", cleanup: "\0" };
        toast.error(`Couldn't save the scripts for copies: ${String(err)}`);
        return false;
      });
    return saving.current;
  };

  const allow = () => {
    AllowCopyScripts(projectName)
      .then(setScripts)
      .catch((err: unknown) => toast.error(`Couldn't allow the repo's scripts: ${String(err)}`));
  };

  return { scripts, draft, edit, unsaved, save, allow };
}
