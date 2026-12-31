import { X } from "lucide-react";
import type { GenerateRequest } from "../generate";
import { GeneratePrompt } from "./GeneratePrompt";
import { GenerateSourceLine } from "./GenerateSourceLine";
import { GenerateSourceThumb } from "./GenerateSourceThumb";

// One of the requests on a shared card: its prompt and file, with its own Edit.
export function GenerateBatchRow({
  request,
  facts,
  prompt,
  editing,
  busy,
  onPrompt,
  onEditing,
  onLeaveOut,
}: {
  request: GenerateRequest;
  facts: string[];
  prompt: string;
  editing: boolean;
  busy: boolean;
  onPrompt: (prompt: string) => void;
  onEditing: (on: boolean) => void;
  onLeaveOut: () => void;
}) {
  return (
    <li className="flex items-center gap-3 border-t border-[var(--border)] py-2 pl-3 pr-2.5 first:border-t-0">
      {request.source && <GenerateSourceThumb source={request.source} small />}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <GeneratePrompt
          prompt={prompt}
          editing={editing}
          speech={request.kind === "speech"}
          oneLine
          onChange={onPrompt}
        />
        <p className="truncate text-[10.5px] text-[var(--text-muted)]" title={request.out}>
          <span className="font-mono">{request.out}</span>
          {facts.map((fact) => ` · ${fact}`)}
        </p>
        {request.source && <GenerateSourceLine source={request.source} />}
      </div>
      <button
        type="button"
        onClick={() => onEditing(!editing)}
        aria-label={editing ? `Done with ${request.out}` : `Edit the prompt of ${request.out}`}
        className="shrink-0 text-xs text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
      >
        {editing ? "Done" : "Edit"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onLeaveOut}
        aria-label={`Don't make ${request.out}`}
        title="Don't make this one"
        className="-ml-1 shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        <X size={13} />
      </button>
    </li>
  );
}
