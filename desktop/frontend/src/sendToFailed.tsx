import { toast } from "./notifications/toast";
import { isPeerName, peerSlugOf, stripMarker } from "./peer/markers";

// An automation's result couldn't be sent to where it goes (sendto.rs).
export interface SendToFailed {
  destination: string;
  // What happened: "Morning triage in saas-app is done."
  title: string;
  // Why, in plain words with the way out. Absent when only `error` tells.
  reason?: string;
  // What the service said.
  error: string;
  jobId?: string | null;
  // As this computer names it; "" for a standalone automation.
  project?: string | null;
}

export type OpenSendTo = (jobId: string, project: string | null) => void;

// The result would otherwise vanish without a word. `openSendTo` leads to where
// the automation says where its results go; a window that can't has no button.
export function showSendToFailed(
  failed: SendToFailed,
  machineName: (slug: string) => string,
  openSendTo?: OpenSendTo,
): void {
  const { destination, title, reason, error, jobId, project } = failed;
  if (!destination) return;
  const from = project && isPeerName(project) ? ` from ${machineName(peerSlugOf(project) ?? "")}` : "";
  toast.error(`Couldn't send to ${destination}${from}`, {
    description: (
      <>
        <span className="block text-[var(--text-primary)]">{title}</span>
        {"\n"}
        <span className="mt-0.5 block">{reason || error}</span>
      </>
    ),
    copy: error,
    action:
      jobId && openSendTo
        ? {
            label: "Open automation",
            onClick: () => openSendTo(jobId, project && stripMarker(project) ? project : null),
          }
        : undefined,
  });
}
