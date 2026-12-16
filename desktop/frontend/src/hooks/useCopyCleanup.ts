import { useEffect, useState } from "react";
import { CopyScripts } from "../../bridge/commands";

/** The script that runs before `copyName` is deleted, or "" when none will. */
export function useCopyCleanup(copyName: string): string {
  const [command, setCommand] = useState("");
  useEffect(() => {
    let live = true;
    setCommand("");
    CopyScripts(copyName)
      .then((scripts) => {
        if (live && scripts && !scripts.cleanup.held) setCommand(scripts.cleanup.command);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [copyName]);
  return command;
}
