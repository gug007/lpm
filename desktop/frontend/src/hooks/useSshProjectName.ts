import { useCallback, useEffect, useRef, useState } from "react";
import { FreeProjectName } from "../../bridge/commands";
import { nameHint, suggestSshProjectName } from "../sshProjectName";

// Names a new SSH project after its folder, and keeps following the folder until
// the person types a name of their own. `apply` puts a suggestion in the field.
export function useSshProjectName({
  open,
  dir,
  user,
  host,
  apply,
}: {
  open: boolean;
  dir: string;
  user: string;
  host: string;
  apply: (name: string) => void;
}) {
  const [own, setOwn] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const suggested = useRef("");

  useEffect(() => {
    if (open) return;
    setOwn(false);
    setHint(null);
    suggested.current = "";
  }, [open]);

  const { name, fromFolder } = suggestSshProjectName({ dir, user, host });
  useEffect(() => {
    if (!open || own) return;
    if (!name) {
      suggested.current = "";
      setHint(null);
      apply("");
      return;
    }
    let stale = false;
    void FreeProjectName(name)
      .then((free: string) => free || name)
      .catch(() => name)
      .then((free: string) => {
        if (stale) return;
        suggested.current = free;
        setHint(nameHint({ name, fromFolder }, free));
        apply(free);
      });
    return () => {
      stale = true;
    };
  }, [open, own, name, fromFolder, apply]);

  return {
    hint: own ? null : hint,
    typed: useCallback(() => setOwn(true), []),
    // Left empty, the field goes back to the suggestion.
    left: useCallback(
      (value: string) => {
        if (value.trim() || !suggested.current) return;
        apply(suggested.current);
        setOwn(false);
      },
      [apply],
    ),
  };
}
