import { useEffect, useMemo, useState } from "react";
import { ClaudeLimitStop } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { limitStopHolds, type LimitStop } from "../claudeLimitStop";
import { readHeld } from "../conversation/agentHeld";
import { screenRows } from "../conversation/agentScreen";
import { peerSlugOf } from "../peer/markers";
import { waitsForReset } from "../sendLater/limitContinue";
import { useSendLater } from "../store/sendLater";
import { agentTargets, useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";

export interface StoppedTab {
  projectName: string;
  target: TerminalTargetInfo;
  stop: LimitStop;
}

// Several agents stop within moments of each other, each listing its project.
const SETTLE_MS = 150;

const sameLimit = (a: LimitStop, b: LimitStop | null): b is LimitStop =>
  b?.kind === "limit" && b.account === a.account && b.window === a.window && b.resetsAt > 0;

/** The other open Claude tabs, in any project of the same computer, that `stop`
 *  stopped too and that have nothing set for its reset yet. Asked while
 *  `visible`, and again when a project the limit stopped a tab in lists its
 *  terminals, as each of them does whenever it stops or lets go another. */
export function useSameLimitTabs(
  projectName: string,
  terminalId: string,
  stop: LimitStop,
  visible: boolean,
): StoppedTab[] {
  const byProject = useTerminalTargets((s) => s.byProject);
  const scheduled = useSendLater((s) => s.items);
  const [asks, setAsks] = useState(0);
  const [stops, setStops] = useState<Record<string, LimitStop>>({});

  const open = useMemo(() => {
    const machine = peerSlugOf(projectName);
    return Object.entries(byProject).flatMap(([project, targets]) =>
      peerSlugOf(project) === machine
        ? agentTargets(targets)
            .filter((t) => t.agent === "claude" && t.id !== terminalId)
            .map((target) => ({ projectName: project, target }))
        : [],
    );
  }, [byProject, projectName, terminalId]);
  const ids = open.map((tab) => tab.target.id).join("\n");
  const stopped = open.filter((tab) => stops[tab.target.id]).map((tab) => tab.projectName);
  const sharing = [...new Set([projectName, ...stopped])].join("\n");

  useEffect(() => {
    if (!visible) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const projects = sharing.split("\n");
    const off = EventsOn("terminals-changed", (project: string) => {
      if (!projects.includes(project)) return;
      timer ??= setTimeout(() => {
        timer = undefined;
        setAsks((n) => n + 1);
      }, SETTLE_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [visible, sharing]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    const terminals = ids ? ids.split("\n") : [];
    void Promise.all(terminals.map((id) => ClaudeLimitStop(id).catch(() => null))).then((found) => {
      if (!live) return;
      setStops(Object.fromEntries(terminals.flatMap((id, i) => (found[i] ? [[id, found[i]]] : []))));
    });
    return () => {
      live = false;
    };
  }, [ids, asks, visible]);

  return useMemo(
    () =>
      open.flatMap(({ projectName: project, target }) => {
        const other = stops[target.id] ?? null;
        if (!sameLimit(stop, other) || !limitStopHolds(other, Date.now())) return [];
        if (scheduled.some((item) => waitsForReset(item, project, target.historyKey))) return [];
        if (readHeld(screenRows(target.id))?.kind === "limit") return [];
        return [{ projectName: project, target, stop: other }];
      }),
    [open, stops, stop, scheduled],
  );
}
