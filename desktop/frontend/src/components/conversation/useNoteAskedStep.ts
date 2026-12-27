import { useEffect, useLayoutEffect } from "react";
import { forgetAskedStep, noteAskedStep } from "../../store/askedStep";

/** Tells the chat's rows which step the card on `terminalId` asks to approve;
 *  nothing without one, for a card that isn't in the chat. */
export function useNoteAskedStep(terminalId: string | null, step: string | undefined): void {
  useLayoutEffect(() => {
    if (terminalId) noteAskedStep(terminalId, step);
  }, [terminalId, step]);
  useEffect(() => () => void (terminalId && forgetAskedStep(terminalId)), [terminalId]);
}
