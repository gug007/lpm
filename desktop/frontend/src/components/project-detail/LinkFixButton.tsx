import { Power } from "lucide-react";
import { PeerReconnect } from "../../../bridge/commands";
import { NEXT_STEP_LABEL } from "../../peer/sidebarStatus";
import { wakePeer } from "../../peer/wakePeer";
import { RefreshIcon } from "../icons";

interface LinkFixButtonProps {
  step: "wake" | "reconnect";
  slug: string;
  machine: string;
}

// What brings a computer that stopped answering back, beside its tag. An icon
// alone where the header is short of room, and at its shortest the tag itself,
// with this laid over it.
export function LinkFixButton({ step, slug, machine }: LinkFixButtonProps) {
  const label = `${NEXT_STEP_LABEL[step]} ${machine}`;
  return (
    <button
      type="button"
      onClick={() => (step === "wake" ? wakePeer(slug, machine) : void PeerReconnect(slug))}
      aria-label={label}
      title={label}
      className="flex rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-medium leading-[15px] tracking-normal text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-cyan)] group-data-[icon-button]/title:px-1.5 group-data-[tag-button]/title:h-full group-data-[tag-button]/title:w-full group-data-[tag-button]/title:items-center group-data-[tag-button]/title:border-[var(--accent-amber)]/40 group-data-[tag-button]/title:bg-transparent group-data-[tag-button]/title:px-[5px] group-data-[tag-button]/title:text-[var(--accent-amber-text)] group-data-[tag-button]/title:hover:bg-[var(--accent-amber)]/[0.14]"
    >
      <span className="group-data-[icon-button]/title:hidden">{NEXT_STEP_LABEL[step]}</span>
      <span
        aria-hidden
        className="hidden h-[15px] items-center group-data-[icon-button]/title:flex [&>svg]:h-[11px] [&>svg]:w-[11px]"
      >
        {step === "wake" ? <Power /> : <RefreshIcon />}
      </span>
    </button>
  );
}
