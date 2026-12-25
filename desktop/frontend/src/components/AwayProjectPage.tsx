import { MACHINE } from "../machineWords";
import { isGoneThere, useAwayProjects } from "../peer/awayProjects";
import { peerRawName } from "../peer/markers";
import { peerStatus } from "../peer/peerStatus";
import { isLinuxHost } from "../peer/platform";
import type { PeerClient } from "../peer/usePeerState";
import { PeerDisconnectedBanner } from "./PeerDisconnectedBanner";
import { PeerProjectGone } from "./PeerProjectGone";

// A project of another computer that isn't in the app's list: its computer
// dropped, or is back without it.
export function AwayProjectPage({ project, peer }: { project: string; peer: PeerClient | undefined }) {
  const away = useAwayProjects();
  const alias = peer?.alias || peer?.host || MACHINE.Noun;
  if (peer?.connected && isGoneThere(away, peer.slug, project)) {
    return <PeerProjectGone name={peerRawName(project)} alias={alias} />;
  }
  return (
    <PeerDisconnectedBanner
      slug={peer?.slug}
      alias={alias}
      status={peer ? peerStatus(peer) : null}
      server={!!peer && isLinuxHost(peer)}
    />
  );
}
