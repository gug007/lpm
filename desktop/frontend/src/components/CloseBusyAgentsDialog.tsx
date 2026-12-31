import { busyPlaceState, busyTitle } from "../busyPlaceState";
import type { CloseQuestion } from "../closeGuard";
import { busyTotal } from "../updateBusyAgents";
import { BusyAgentPlaceList } from "./BusyAgentPlaceList";
import { CloseAgainHint } from "./CloseAgainHint";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface CloseBusyAgentsDialogProps {
  question: CloseQuestion | null;
  onCancel: () => void;
  onCloseNow: () => void;
  onCloseWhenDone: () => void;
  onKeepOpen: () => void;
}

const CLOSING = {
  tab: "Closing this tab",
  others: "Closing the other tabs",
  right: "Closing the tabs to the right",
  pane: "Closing this pane",
};

export function CloseBusyAgentsDialog({
  question,
  onCancel,
  onCloseNow,
  onCloseWhenDone,
  onKeepOpen,
}: CloseBusyAgentsDialogProps) {
  const total = question ? busyTotal(question.agents) : 0;
  const waiting = question?.keepOpen !== undefined;
  if (question?.unsure) {
    return (
      <ConfirmDialog
        open
        title="This agent may still be working"
        confirmLabel="Close now"
        variant="destructive"
        body={
          <>
            It hasn't told lpm what it's doing. {CLOSING[question.what]} ends it, even mid-task:
            <BusyAgentPlaceList places={question.agents} detail={() => ""} />
            <CloseAgainHint />
          </>
        }
        onCancel={onCancel}
        onConfirm={onCloseNow}
      />
    );
  }
  return (
    <ConfirmDialog
      open={question !== null}
      title={busyTitle(total)}
      secondaryLabel="Close now"
      onSecondary={onCloseNow}
      confirmLabel={waiting ? "Keep open" : "Close when done"}
      body={
        question && (
          <>
            {waiting && "It closes by itself when the agent is done. "}
            {CLOSING[question.what]} {waiting && "now "}ends {total === 1 ? "it" : "them"} mid-task:
            <BusyAgentPlaceList places={question.agents} detail={busyPlaceState} />
            {question.what === "tab" && <CloseAgainHint />}
          </>
        )
      }
      onCancel={onCancel}
      onConfirm={waiting ? onKeepOpen : onCloseWhenDone}
    />
  );
}
