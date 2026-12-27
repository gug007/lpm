import { peerAlias, usePeerState } from "../../peer/usePeerState";

export function RestoringFrom({ slug }: { slug: string }) {
  const { state, loaded } = usePeerState();
  if (!loaded) return null;
  return <p className="opacity-70">Waiting for {peerAlias(state.peers, slug)}</p>;
}
