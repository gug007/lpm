import { Play, SquareTerminal } from "lucide-react";
import { useRef } from "react";
import { showService } from "../../showService";
import { ClockIcon } from "../icons";
import { PagePanel } from "./PagePanel";
import { PagePanelButton } from "./PagePanelButton";
import type { PageTones } from "./pageTones";
import { ServiceTail } from "./ServiceTail";
import { useServiceTail } from "./useServiceTail";

interface WaitingForServiceProps {
  projectName: string;
  service: string;
  /** The server as the project knows it, such as "localhost:3000". */
  server: string;
  /** False while the service doesn't run. */
  up: boolean;
  tones: PageTones;
  onStart: () => void;
  onCancel: () => void;
}

/** The page area while the service an address belongs to has yet to answer, or
 *  to be started. */
export function WaitingForService({ projectName, service, server, up, tones, onStart, onCancel }: WaitingForServiceProps) {
  const ran = useRef(up);
  ran.current ||= up;
  const tail = useServiceTail(projectName, service);
  const stopped = ran.current
    ? `It stopped before ${server} answered.`
    : `${server} is its address. The page opens here once it answers.`;

  return (
    <PagePanel
      icon={<ClockIcon size={28} />}
      title={up ? `Waiting for ${service}` : `${service} isn't running`}
      text={up ? `${server} isn't answering yet. The page opens here as soon as it does.` : stopped}
      tones={tones}
      actions={
        <>
          {!up && (
            <PagePanelButton tones={tones} onClick={onStart}>
              <Play size={12} />
              Start {service}
            </PagePanelButton>
          )}
          {tail.length > 0 && (
            <PagePanelButton tones={tones} onClick={() => showService(projectName, service)}>
              <SquareTerminal size={12} />
              Show log
            </PagePanelButton>
          )}
          <PagePanelButton tones={tones} onClick={onCancel}>
            Cancel
          </PagePanelButton>
        </>
      }
    >
      {tail.length > 0 && <ServiceTail service={service} lines={tail} tones={tones} />}
    </PagePanel>
  );
}
