import { buildTerminalPayload } from "./composerPayload";
import { listPhrase } from "./cronDescribe";
import { heldFromTab } from "./conversation/heldFromAgent";
import { plural } from "./projectArchive";
import type { SendTargetRow } from "./sendTargets";
import { useEndedTerminals } from "./store/endedTerminals";
import { sendToTerminal } from "./store/terminalTargets";

/** How a prompt fared in one open tab. `why` is empty when its own notice already said it. */
export type TabDelivery = { row: SendTargetRow; ok: true } | { row: SendTargetRow; ok: false; why: string };

/** Runs a prompt in an open tab, its images brought to that tab's computer first. */
export async function deliverToTab(
  row: SendTargetRow,
  text: string,
  images: Record<string, string>,
): Promise<TabDelivery> {
  try {
    const payload = await buildTerminalPayload(row.terminalId, text, images);
    if (heldFromTab(row.projectName, row.terminalId)) return { row, ok: false, why: "" };
    if (sendToTerminal(row.projectName, row.terminalId, payload)) return { row, ok: true };
    const ended = row.terminalId in useEndedTerminals.getState().ended;
    const why = ended
      ? `${row.label} has ended. Restart it or close its tab.`
      : `${row.label} isn't accepting input right now.`;
    return { row, ok: false, why };
  } catch (err) {
    return { row, ok: false, why: `Couldn't reach ${row.label}: ${String(err)}` };
  }
}

const place = (row: SendTargetRow) => `${row.label} in ${row.projectLabel}`;

export const sentToTabsText = (count: number) => `Sent to ${plural(count, "tab")}`;

/** Names the tabs that didn't take a prompt, and how many did. */
export function missedTabsText(done: TabDelivery[]): { title: string; description: string } {
  const missed = done.filter((d) => !d.ok);
  const sent = done.length - missed.length;
  return {
    title: `${listPhrase(missed.map((d) => place(d.row)))} couldn't take the prompt`,
    description: `${sent > 0 ? `It went to ${plural(sent, "tab")}. ` : ""}It's still in the box to try again.`,
  };
}
