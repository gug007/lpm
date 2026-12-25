import { useCallback, useEffect, useState } from "react";
import { COLLECTION_SCHEDULED } from "../store/messageHistory";
import { useScheduledHistory } from "../store/scheduledHistory";
import { TerminalHistoryPanel, type TerminalHistoryPanelProps } from "./TerminalHistoryPanel";

type ScheduledHistoryPanelProps = Pick<
  TerminalHistoryPanelProps,
  "terminalId" | "projectName" | "terminalLabel" | "onPick" | "onSend" | "boxRef"
>;

// History opened on Scheduled over an input, for the notice's Show them.
export function ScheduledHistoryPanel(props: ScheduledHistoryPanelProps) {
  const { terminalId } = props;
  const asked = useScheduledHistory((s) => s.askedOf === terminalId);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!asked) return;
    setOpen(true);
    useScheduledHistory.getState().taken();
  }, [asked]);

  return (
    <TerminalHistoryPanel {...props} open={open} onClose={close} scheduled initialCollection={COLLECTION_SCHEDULED} />
  );
}
