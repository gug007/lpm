import { busyPlaceState, busyTitle } from "../busyPlaceState";
import { busyTotal, type BusyAgentPlace } from "../updateBusyAgents";
import { BusyAgentPlaceList } from "./BusyAgentPlaceList";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface QuitBusyAgentsDialogProps {
  places: BusyAgentPlace[] | null;
  /** Their terminals can keep running with lpm closed, which quitting now does. */
  canKeep: boolean;
  onCancel: () => void;
  onQuitNow: () => void;
  onQuitWhenDone: () => void;
  onStopEverything: () => void;
}

export function QuitBusyAgentsDialog({
  places,
  canKeep,
  onCancel,
  onQuitNow,
  onQuitWhenDone,
  onStopEverything,
}: QuitBusyAgentsDialogProps) {
  const total = places ? busyTotal(places) : 0;
  const one = total === 1;
  return (
    <ConfirmDialog
      open={places !== null}
      title={busyTitle(total)}
      secondaryLabel={canKeep ? "Stop everything" : "Quit now"}
      onSecondary={canKeep ? onStopEverything : onQuitNow}
      confirmLabel={canKeep ? "Keep agents running" : "Quit when done"}
      body={
        <>
          {canKeep
            ? `${one ? "It can keep" : "They can keep"} working with lpm closed, and ${
                one ? "its tab picks" : "their tabs pick"
              } up where ${one ? "it is" : "they are"} when you open lpm again:`
            : `Quitting now ends ${one ? "it" : "them"} mid-task:`}
          <BusyAgentPlaceList places={places} detail={busyPlaceState} />
        </>
      }
      onCancel={onCancel}
      onConfirm={canKeep ? onQuitNow : onQuitWhenDone}
    />
  );
}
