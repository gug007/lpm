import { BrowserOpenURL } from "../../bridge/runtime";
import type { AboutLink } from "../aboutLinks";
import { LinkIcon } from "./LinkIcon";

const TYPING_REST_MS = 600;

// One link found in an About as it's typed, as a dashed chip that opens it.
export function AboutLinkChip({ link }: { link: AboutLink }) {
  return (
    <button
      type="button"
      onClick={() => BrowserOpenURL(link.url)}
      title={`Open ${link.what}: ${link.url}`}
      className="inline-flex h-5 max-w-[14rem] items-center gap-1 rounded-md border border-dashed border-[var(--border)] px-1.5 text-[11.5px] text-[var(--text-secondary)] transition-colors hover:border-[var(--text-muted)] hover:text-[var(--text-primary)]"
    >
      <LinkIcon link={link} size={11} waitMs={TYPING_REST_MS} />
      <span className="truncate">{link.name}</span>
    </button>
  );
}
