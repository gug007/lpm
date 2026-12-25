import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CancelBrowserPick, NameBrowserPick, PickInBrowser, StepBrowserPick } from "../../../bridge/commands";
import { useEventListener } from "../../hooks/useEventListener";
import { toast } from "../../notifications/toast";
import { useComposerStore } from "../../store/composer";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { keysBelongElsewhere } from "../board/boardKeys";
import type { BrowserPick } from "./pickPrompt";
import { pickChoices, pickHintName, pickTargetOf } from "./pickTarget";
import { sendPickToAgent } from "./sendPickToAgent";

const NO_TERMINAL = "Open an agent or a terminal in this project, then pick again";
const NONE: TerminalTargetInfo[] = [];
// How long the page may be out of view before its pick ends. Where a page can't
// stay up under a menu, it takes a moment to be back once the menu closes.
const GONE_MS = 250;

export interface PagePick {
  picking: boolean;
  /** Starts a pick, or ends the one running. */
  toggle: () => Promise<void>;
  /** Who gets it, or null when the project has no terminal open. */
  target: TerminalTargetInfo | null;
  /** The open agents it can go to. */
  choices: TerminalTargetInfo[];
  /** Sends this one pick to another of them. */
  choose: (terminalId: string) => void;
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
  const target = pickTargetOf(targets, recent, chosen);
  const choices = useMemo(() => pickChoices(targets, target), [targets, target]);
  const name = pickHintName(target);

  const mounted = useRef(true);
  const pickingRef = useRef(false);
  const chosenRef = useRef(chosen);
  chosenRef.current = chosen;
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

  // The page hears these itself while it has the keyboard; the app has it right
  // after a click on its toolbar.
  useEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        if (!document.querySelector("[data-context-menu], [data-modal-overlay]")) cancel();
        return;
      }
      if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || keysBelongElsewhere(e)) return;
      e.preventDefault();
      e.stopPropagation();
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
    try {
      const pick = (await PickInBrowser(id, name)) as BrowserPick | null;
      if (!pick) return;
      const sent = await sendPickToAgent(projectName, pick, chosenRef.current);
      if (!sent) toast.error(NO_TERMINAL);
      else if (!sent.pictured) toast.warning(`Added to ${sent.target.label || "the agent"}'s input without a picture`);
    } catch (err) {
      toast.error(String(err));
    } finally {
      pickingRef.current = false;
      if (mounted.current) {
        setPicking(false);
        setChosen(null);
        setChoosing(false);
      }
    }
  }, [id, projectName, name, cancel]);

  return { picking, toggle, target, choices, choose: setChosen, choosing, setChoosing };
}
