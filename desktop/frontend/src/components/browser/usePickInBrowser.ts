import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CancelBrowserPick,
  NameBrowserPick,
  PickInBrowser,
  SendBrowserPick,
  StepBrowserPick,
} from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { useEventListener } from "../../hooks/useEventListener";
import { toast } from "../../notifications/toast";
import { useComposerStore } from "../../store/composer";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { keysBelongElsewhere } from "../board/boardKeys";
import { pickDestinations, type PickDestination } from "./pickTarget";
import { sendPicksToAgent } from "./sendPickToAgent";
import { usePickStarts } from "./usePickStarts";

const NO_TERMINAL = "Open an agent or a terminal in this project, then pick again";
const NO_TAB = "No agent opened, so what you picked went nowhere";
const NONE: TerminalTargetInfo[] = [];
// How long the page may be out of view before its pick ends. Where a page can't
// stay up under a menu, it takes a moment to be back once the menu closes.
const GONE_MS = 250;

export interface PagePick {
  picking: boolean;
  /** Starts a pick, or ends the one running. */
  toggle: () => Promise<void>;
  /** How many are picked so far to go together; none for a single pick. */
  count: number;
  /** Sends those. */
  send: () => void;
  /** Who gets it, or null when the project has no tab open nor an agent to start. */
  target: PickDestination | null;
  /** The open agents it can go to, or with no tab open those it can start. */
  choices: PickDestination[];
  /** Sends this one pick to another of them. */
  choose: (id: string) => void;
  /** Whether the list of agents is open. */
  choosing: boolean;
  setChoosing: (open: boolean) => void;
}

/** Picking on the browser tab `id`'s page for one of the project's agents. It
 *  ends on Esc, when the page goes out of view, and when the tab closes. */
export function usePickInBrowser(id: string, projectName: string, shown: boolean): PagePick {
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const targets = useTerminalTargets((s) => s.byProject[projectName]) ?? NONE;
  const recent = useComposerStore((s) => s.recent[projectName]);
  const [count, setCount] = useState(0);
  const starts = usePickStarts(projectName, shown && targets.length === 0);
  const { target, choices } = useMemo(
    () => pickDestinations(targets, recent, chosen, starts),
    [targets, recent, chosen, starts],
  );
  const name = target?.hint ?? null;

  const mounted = useRef(true);
  const pickingRef = useRef(false);
  const targetRef = useRef(target);
  targetRef.current = target;
  const told = useRef<string | null>(null);

  const cancel = useCallback(() => {
    if (pickingRef.current) CancelBrowserPick(id).catch(() => {});
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancel();
    };
  }, [cancel]);

  useEffect(() => {
    if (!picking || shown || choosing) return;
    const timer = setTimeout(cancel, GONE_MS);
    return () => clearTimeout(timer);
  }, [picking, shown, choosing, cancel]);

  useEffect(() => {
    if (!picking || told.current === name) return;
    told.current = name;
    NameBrowserPick(id, name).catch(() => {});
  }, [id, picking, name]);

  useEffect(() => {
    if (!picking) return;
    return EventsOn("browser-pick-count", (p?: { id: string; count: number }) => {
      if (p?.id === id) setCount(p.count);
    });
  }, [id, picking]);

  const send = useCallback(() => {
    SendBrowserPick(id).catch(() => {});
  }, [id]);

  // The page hears these itself while it has the keyboard; the app has it right
  // after a click on its toolbar.
  useEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        if (!document.querySelector("[data-context-menu], [data-modal-overlay]")) cancel();
        return;
      }
      const sends = e.key === "Enter" && count > 0;
      if ((!sends && e.key !== "ArrowUp" && e.key !== "ArrowDown") || keysBelongElsewhere(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (sends) {
        send();
        return;
      }
      StepBrowserPick(id, e.key === "ArrowUp").catch(() => {});
    },
    window,
    picking,
    true,
  );

  const toggle = useCallback(async () => {
    if (pickingRef.current) {
      cancel();
      return;
    }
    pickingRef.current = true;
    told.current = name;
    setPicking(true);
    const ended = () => {
      pickingRef.current = false;
      if (!mounted.current) return;
      setPicking(false);
      setCount(0);
      setChosen(null);
      setChoosing(false);
    };
    try {
      const picks = await PickInBrowser(id, name);
      const to = targetRef.current;
      ended();
      if (!picks?.length) return;
      const sent = to && (await sendPicksToAgent(projectName, picks, to));
      if (!sent) toast.error(to ? NO_TAB : NO_TERMINAL);
      else if (sent.unpictured > 0) toast.warning(withoutPictures(to, picks.length, sent.unpictured));
    } catch (err) {
      ended();
      toast.error(String(err));
    }
  }, [id, projectName, name, cancel]);

  return { picking, toggle, count, send, target, choices, choose: setChosen, choosing, setChoosing };
}

function withoutPictures({ tab, start }: PickDestination, picked: number, without: number): string {
  const whose = `${tab?.label || start?.label || "the agent"}'s input`;
  if (picked === 1) return `Added to ${whose} without a picture`;
  return `Added to ${whose}, ${without === picked ? "all" : without} of them without a picture`;
}
