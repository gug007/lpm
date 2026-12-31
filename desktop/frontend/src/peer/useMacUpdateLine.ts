import { useState } from "react";
import { useAppStore } from "../store/app";
import {
  cancelMacUpdate,
  macUpdateImpact,
  scheduleMacUpdate,
  startMacUpdate,
  unscheduleMacUpdate,
  useMacUpdates,
} from "../store/macUpdates";
import { useUpdateTarget } from "../store/releaseVersions";
import { useSettingsStore } from "../store/settings";
import type { UpdateImpact } from "../updateImpact";
import { macUpdateLine, type MacUpdateLine, type MacUpdatePeer } from "./macUpdate";

/** What updating the Mac would stop, asked about before it starts. `impact` is
 *  null when its lpm can't say. */
export interface MacUpdateQuestion {
  impact: UpdateImpact | null;
}

export type MacUpdateAnswer = "now" | "wait" | "cancel";

/** What a paired Mac's header or row says about updating it, and its action:
 *  start the update, or cancel the one under way or waiting. An update that
 *  would stop work there asks first, through `question` and `answer`. */
export function useMacUpdateLine(
  slug: string,
  name: string,
  peer: MacUpdatePeer,
): {
  line: MacUpdateLine | null;
  act: () => void;
  question: MacUpdateQuestion | null;
  answer: (answer: MacUpdateAnswer) => void;
} {
  const target = useUpdateTarget();
  const channel = useSettingsStore((s) => s.updateChannel ?? "stable");
  const update = useMacUpdates((s) => s[slug]);
  const [looking, setLooking] = useState(false);
  const [question, setQuestion] = useState<MacUpdateQuestion | null>(null);
  const line = macUpdateLine(update, peer, target, channel);

  const start = () => void startMacUpdate(slug, name, peer.version ?? "", target);

  const request = async () => {
    if (looking || question) return;
    setLooking(true);
    const impact = peer.supportsUpdateReview
      ? await macUpdateImpact(slug, useAppStore.getState().projects)
      : null;
    setLooking(false);
    if (impact && impact.stops.length === 0 && impact.waits.length === 0) start();
    else setQuestion({ impact });
  };

  const act = () => {
    if (line?.action?.kind === "update") void request();
    else if (line?.action?.kind === "cancel") void cancelMacUpdate(slug);
    else if (line?.action?.kind === "unschedule") void unscheduleMacUpdate(slug);
  };

  const answer = (chosen: MacUpdateAnswer) => {
    setQuestion(null);
    if (chosen === "now") start();
    else if (chosen === "wait") void scheduleMacUpdate(slug, name);
  };

  return { line, act, question, answer };
}
