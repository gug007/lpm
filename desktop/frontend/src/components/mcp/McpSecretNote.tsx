import { BTN_ON_NOTE } from "../ui/buttons";
import { MCP_NOTE } from "./mcpNote";
import { joined } from "./mcpText";

interface McpSecretNoteProps {
  // The files the value is written in.
  files: string[];
  // They're the project's, which everyone who clones it gets.
  shared: boolean;
  onFromShell: () => void;
}

/** Under a key, token or password that sits in a file as text. */
export function McpSecretNote({ files, shared, onFromShell }: McpSecretNoteProps) {
  const committed = `, which ${files.length === 1 ? "is" : "are"} usually committed`;
  return (
    <div className={`${MCP_NOTE} flex items-center gap-2.5 py-1.5`}>
      <p className="min-w-0 flex-1">
        Plain text in {joined.format(files)}
        {shared && committed}.
      </p>
      <button type="button" onClick={onFromShell} className={`shrink-0 ${BTN_ON_NOTE}`}>
        Read it from my shell
      </button>
    </div>
  );
}
