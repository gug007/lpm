import { useChatReadAloud, useDockReadAloud } from "../store/readAloudDock";
import { useVoiceOfferPlace } from "../store/voiceOffer";
import { ComposerReading } from "./ComposerReading";
import { ReadAloudOffer } from "./ReadAloudOffer";

// A reading's player as the top row of the composer it's docked in, so it never
// covers the input. Only the composer of the pane in front docks it, which may
// be another tab's than the reply's. With no voice installed to read with, it
// offers one.
export function ComposerReadAloudBar({
  docked,
  terminalId,
  projectName,
}: {
  docked: boolean;
  terminalId: string;
  projectName: string;
}) {
  const shown = useChatReadAloud();
  useVoiceOfferPlace(docked);
  useDockReadAloud(docked && shown !== null);
  if (!docked || !shown) return null;
  if (shown === "offer") return <ReadAloudOffer />;
  return <ComposerReading terminalId={terminalId} projectName={projectName} />;
}
