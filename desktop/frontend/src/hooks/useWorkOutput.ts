import { useEffect, useRef, useState } from "react";
import { WorkOutput as ReadWorkOutput } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { WORK_OUTPUT, type WorkOutput } from "../workOutput";

const AT_MOST_EVERY_MS = 500;

// What command `id` printed, followed until it is over: undefined until read, null
// when it isn't kept. The computer it is on says once after each reading that there
// is more, and nothing until then.
// `readAt` is when the list it is in was last read: it may have ended since, or
// its computer be back.
export function useWorkOutput(projectName: string, id: number, readAt: number): WorkOutput | null | undefined {
  const [output, setOutput] = useState<WorkOutput | null>();
  const readSoon = useRef(() => {});

  useEffect(() => {
    let timer: number | undefined;
    let started = 0;
    let turn = 0;
    let shown = 0;
    let over = false;
    const read = async () => {
      timer = undefined;
      if (document.hidden) return;
      started = Date.now();
      const mine = ++turn;
      const now = await ReadWorkOutput(projectName, id).catch(() => null);
      if (mine < shown) return;
      shown = mine;
      over = !!now?.ended;
      setOutput(now);
    };
    const soon = () => {
      if (over) return;
      timer ??= window.setTimeout(read, Math.max(0, started + AT_MOST_EVERY_MS - Date.now()));
    };
    readSoon.current = soon;
    const off = EventsOn(WORK_OUTPUT, (printed: { id: number }) => {
      if (printed.id === id) soon();
    });
    document.addEventListener("visibilitychange", soon);
    return () => {
      shown = Infinity;
      window.clearTimeout(timer);
      off();
      document.removeEventListener("visibilitychange", soon);
    };
  }, [projectName, id]);

  useEffect(() => readSoon.current(), [projectName, id, readAt]);

  return output;
}
