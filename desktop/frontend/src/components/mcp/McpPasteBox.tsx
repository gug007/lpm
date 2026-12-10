import { useState } from "react";
import { FIELD_CLASS } from "../ui/fields";
import { parsePasted, type PastedServer } from "./mcpParse";

interface McpPasteBoxProps {
  onUse: (server: PastedServer) => void;
  onClose: () => void;
}

// Paste a server from a README: its JSON (any agent's shape) or the
// `claude mcp add …` line, and the form fills itself in.
export function McpPasteBox({ onUse, onClose }: McpPasteBoxProps) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const use = (value: string) => {
    const server = parsePasted(value);
    if (!server) {
      setFailed(true);
      return;
    }
    onUse(server);
  };
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40 p-2.5">
      <textarea
        autoFocus
        value={text}
        rows={6}
        onChange={(e) => {
          setText(e.target.value);
          setFailed(false);
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData("text");
          if (parsePasted(pasted)) {
            e.preventDefault();
            use(pasted);
          }
        }}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        placeholder={'{ "mcpServers": { "context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"] } } }\n\nor  claude mcp add context7 -- npx -y @upstash/context7-mcp'}
        aria-label="Server JSON or mcp add command"
        spellCheck={false}
        className={`${FIELD_CLASS} resize-y px-2.5 py-1.5 font-mono text-[12px]`}
      />
      <div className="flex items-center gap-2">
        <p className={`min-w-0 flex-1 text-[11.5px] ${failed ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}>
          {failed ? "No server found in that. Paste its JSON or its mcp add command." : "Paste a server's JSON or its mcp add command."}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-2.5 py-1 text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => use(text)}
          className="rounded-md bg-[var(--bg-active)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:brightness-110 disabled:opacity-40"
        >
          Fill in
        </button>
      </div>
    </div>
  );
}
