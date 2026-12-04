import { ExternalLink } from "lucide-react";
import { openExternal } from "../messageLinks";

const PILL =
  "flex h-[20px] shrink-0 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-[var(--accent-blue-text)] bg-[color-mix(in_srgb,var(--accent-blue)_12%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent-blue)_20%,transparent)]";

// The page a step made or changed, at the end of its line, opening in the browser.
export function ConversationStepLink({ url, name }: { url: string; name?: string }) {
  return (
    <a
      href={url}
      onClick={(e) => openExternal(e, url)}
      title={url}
      aria-label={name ? `Open ${name}` : "Open in browser"}
      className={`ml-1.5 ${PILL}`}
    >
      Open
      <ExternalLink size={10} aria-hidden="true" />
    </a>
  );
}
