import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { Tooltip } from "../ui/Tooltip";

interface ServiceCommandProps {
  cmd: string;
}

// The command a service runs, next to its name on its own pane. A click
// copies it.
export function ServiceCommand({ cmd }: ServiceCommandProps) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    if (await copyToClipboard(cmd)) flashCopied();
  };

  return (
    <Tooltip content={copied ? "Copied" : "Copy command"} side="bottom" align="start" triggerClassName="flex min-w-0">
      <button
        type="button"
        onClick={() => void copy()}
        className="min-w-0 truncate rounded px-1 font-normal transition-colors hover:bg-[var(--terminal-header-hover)] hover:text-[var(--terminal-tab-active)]"
      >
        {cmd}
      </button>
    </Tooltip>
  );
}
