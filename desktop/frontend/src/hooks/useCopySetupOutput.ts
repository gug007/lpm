import { useEffect, useState } from "react";
import { CopySetupOutput } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { COPY_SETUP_OUTPUT } from "../copySetup";

/** What `name`'s setup printed so far, followed while it's `visible`: null until
 *  read and once it's over. The computer it's on says once after each reading that
 *  there is more, and nothing until then. */
export function useCopySetupOutput(name: string, visible: boolean): string | null {
  const [output, setOutput] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let turn = 0;
    const read = async () => {
      if (document.hidden) return;
      const mine = ++turn;
      const now = await CopySetupOutput(name).catch(() => null);
      if (mine === turn) setOutput(now);
    };
    void read();
    const off = EventsOn(COPY_SETUP_OUTPUT, (printed: { name?: string } | null) => {
      if (printed?.name === name) void read();
    });
    const onVisible = () => void read();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      turn = -1;
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [name, visible]);

  return output;
}
