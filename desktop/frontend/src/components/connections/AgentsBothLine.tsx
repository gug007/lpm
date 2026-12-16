import { agentsLevel, agentsSummary, agentWays, setAgentAccess } from "../../peer/agentAccess";
import { sharedWords } from "../../peer/platform";
import type { PeerClient, PeerHostDevice } from "../../peer/usePeerState";
import { Toggle } from "../ui/Toggle";
import { DetailLine } from "./DetailLine";
import { RowLink } from "./RowLink";
import { useSaving } from "./useSaving";

// Whether agents may copy files and run commands across two computers, both
// ways in one switch. Access set narrower than that, as older versions let you,
// shows as partly on.
export function AgentsBothLine({
  name,
  peer,
  device,
  hostEnabled,
}: {
  name: string;
  peer: PeerClient | null;
  device: PeerHostDevice | null;
  hostEnabled: boolean;
}) {
  const { busy, run } = useSaving("Couldn't change what agents may do");
  const ways = agentWays(peer, device, hostEnabled);
  const level = agentsLevel(ways);
  const { noun, plural } = sharedWords(peer ?? device ?? {});
  const title = `Agents work on both ${plural}`;
  const set = (on: boolean) => void run(() => setAgentAccess(ways, peer, device, on));

  return (
    <DetailLine
      title={title}
      subtitle={
        <>
          {agentsSummary(ways, peer, name, noun)}{" "}
          {level === "some" && <RowLink label="Allow all of it" disabled={busy} onClick={() => set(true)} />}
        </>
      }
    >
      <Toggle
        enabled={level === "all" || level === "some"}
        aria-label={title}
        disabled={busy || level === null}
        onChange={set}
      />
    </DetailLine>
  );
}
