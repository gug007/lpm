import { busyAgentsText, quitPlaceState, quitTitle } from "../busyPlaceState";
import type { AskingAgent } from "../quitAsking";
import type { LongCommand } from "../quitCommands";
import type { ServicesPlace } from "../quitServices";
import { quitText } from "../quitText";
import { busyTotal, type BusyAgentPlace } from "../updateBusyAgents";
import { AnswerAgentButton } from "./AnswerAgentButton";
import { BusyAgentPlaceList } from "./BusyAgentPlaceList";
import { LongCommandRow } from "./LongCommandRow";
import { QuitServicesBox } from "./QuitServicesBox";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface QuitBusyAgentsDialogProps {
  places: BusyAgentPlace[] | null;
  /** The agents of those places that wait for an answer. */
  questions: AskingAgent[];
  commands: LongCommand[];
  /** Their terminals can keep running with lpm closed, which quitting now does. */
  canKeep: boolean;
  /** The services that go on with lpm closed unless `stopServices`. */
  services: ServicesPlace[];
  stopServices: boolean;
  onStopServices: (stop: boolean) => void;
  onCancel: () => void;
  onAnswer: (agent: AskingAgent) => void;
  onQuitNow: () => void;
  onQuitWhenDone: () => void;
  onStopEverything: () => void;
}

export function QuitBusyAgentsDialog({
  places,
  questions,
  commands,
  canKeep,
  services,
  stopServices,
  onStopServices,
  onCancel,
  onAnswer,
  onQuitNow,
  onQuitWhenDone,
  onStopEverything,
}: QuitBusyAgentsDialogProps) {
  const one = (places ? busyTotal(places) : 0) + commands.length === 1;
  const agentsOnly = commands.length === 0;
  const now = Date.now();
  const questionIn = (place: BusyAgentPlace) => questions.find((agent) => agent.project === place.key);
  return (
    <ConfirmDialog
      open={places !== null}
      title={quitTitle(places ?? [], commands)}
      widthClassName="w-[484px] max-w-[calc(100vw-32px)]"
      secondaryLabel="Stop all and quit"
      secondaryVariant="destructive"
      onSecondary={onStopEverything}
      confirmLabel={canKeep ? `Quit, keep ${one ? "it" : "them"} running` : "Quit when done"}
      body={
        <>
          {quitText(places ?? [], commands, canKeep)}
          <BusyAgentPlaceList
            places={places}
            detail={(place) => (agentsOnly ? quitPlaceState(place, questionIn(place), now) : busyAgentsText(place))}
            action={(place) => {
              const agent = questionIn(place);
              return agent && <AnswerAgentButton agent={agent} onAnswer={onAnswer} />;
            }}
          >
            {commands.map((command) => (
              <LongCommandRow key={command.id} command={command} />
            ))}
          </BusyAgentPlaceList>
          {services.length > 0 && (
            <QuitServicesBox services={services} checked={stopServices} onChange={onStopServices} />
          )}
        </>
      }
      onCancel={onCancel}
      onConfirm={canKeep ? onQuitNow : onQuitWhenDone}
    />
  );
}
