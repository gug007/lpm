import { useEffect } from "react";
import { create } from "zustand";
import { isPlanLimitText } from "../limitSwitchOffer";
import { noticeKind } from "./notices";
import type { ConversationItem } from "./types";

// The terminals whose chat ends in something other than the card of the plan
// limit that stopped it, such as a /model typed since. The card offers the ways
// on only as the last entry, so the limit bar has to.
const usePast = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set() }));

function setPast(terminalId: string, past: boolean) {
  const { ids } = usePast.getState();
  if (ids.has(terminalId) === past) return;
  const next = new Set(ids);
  if (past) next.add(terminalId);
  else next.delete(terminalId);
  usePast.setState({ ids: next });
}

export const isLimitCard = (item: ConversationItem | undefined): boolean =>
  item?.kind === "notice" && noticeKind(item) === "error" && isPlanLimitText(item.text);

/** Tells the limit bar whether an idle chat's last entry offers the ways on. */
export function useTellLimitCard(terminalId: string, idle: boolean, last: ConversationItem | undefined) {
  const past = idle && !!last && !isLimitCard(last);
  useEffect(() => {
    setPast(terminalId, past);
    return () => setPast(terminalId, false);
  }, [terminalId, past]);
}

export const usePastLimitCard = (terminalId: string): boolean => usePast((s) => s.ids.has(terminalId));
