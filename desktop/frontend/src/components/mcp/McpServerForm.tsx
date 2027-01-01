import { useState, type ClipboardEvent } from "react";
import { ClipboardPaste, Trash2 } from "lucide-react";
import { TRANSPORT_LABEL, type McpProblemKind, type McpServerList, type McpTransport } from "../../mcpServers";
import { isMac } from "../../platform";
import { FIELD_CLASS } from "../ui/fields";
import { useNarrowTab } from "../commands/narrowTab";
import { SegmentedControl } from "../ui/SegmentedControl";
import { McpAgentChips } from "./McpAgentChips";
import { McpBlockedNote } from "./McpBlockedNote";
import { draftIssue, isDirty, savedFiles, savedIn, withPasted, type McpDraft } from "./mcpDraft";
import { McpEnvRows } from "./McpEnvRows";
import { fromCommandLine, parsePasted, type PastedServer } from "./mcpParse";
import { MCP_NOTE } from "./mcpNote";
import { McpPasteBox } from "./McpPasteBox";
import { McpPasteField } from "./McpPasteField";
import { McpPlaceField } from "./McpPlaceField";

interface McpServerFormProps {
  draft: McpDraft;
  list: McpServerList;
  projectLabel: string;
  // What this computer calls the connected one the project is on, null for one here.
  host: string | null;
  saving: boolean;
  onChange: (draft: McpDraft) => void;
  onSave: () => void;
  onRemove: () => void;
  // Lets the saved server start in this project, leaving the form as it is.
  onAllow: () => void;
}

const LABEL = "text-[11.5px] font-medium text-[var(--text-muted)]";
const NOTE = `${MCP_NOTE} py-2`;
// What keeps every agent from using a server.
const BLOCKED: McpProblemKind[] = ["missing", "approval", "trust"];
const SAVE_KEYS = isMac ? "⌘S" : "Ctrl+S";
const TRANSPORTS = (["stdio", "http", "sse"] as const).map((value) => ({ value, label: TRANSPORT_LABEL[value] }));

// The right column of the MCP servers view: one server's name, how it's
// started or reached, its environment or headers, where it's kept and which
// agents get it. ⌘S or Save writes it into each agent's own file.
export function McpServerForm({ draft, list, projectLabel, host, saving, onChange, onSave, onRemove, onAllow }: McpServerFormProps) {
  const isNew = draft.original === null;
  const [pasting, setPasting] = useState(false);
  // A new server starts with a field for what its README shows, until that's used.
  const [filled, setFilled] = useState(!isNew);
  const narrow = useNarrowTab();
  const dirty = isDirty(draft);
  const problem = list.servers.find((r) => r.key === draft.original?.key)?.problem ?? null;
  // Saving is what adds it to the other accounts, so there's something to save.
  const missing = problem?.kind === "accounts" && draft.agents.includes("claude");
  const issue = draftIssue(draft, list);
  const shown = dirty || missing ? issue : null;
  const canSave = (dirty || missing) && !issue && !saving;
  const stdio = draft.transport === "stdio";
  const set = (patch: Partial<McpDraft>) => onChange({ ...draft, ...patch });

  const files = { names: savedFiles(draft), shared: draft.group === "project" && !draft.private };
  const use = (server: PastedServer) => {
    setPasting(false);
    setFilled(true);
    onChange(withPasted(draft, server));
  };
  const pasteServer = (e: ClipboardEvent): boolean => {
    const server = parsePasted(e.clipboardData.getData("text"));
    if (!server) return false;
    e.preventDefault();
    use(server);
    return true;
  };

  const fieldClass = (field: string) =>
    `${FIELD_CLASS} px-2.5 py-1.5 font-mono text-[12.5px] ${shown?.field === field ? "!border-[var(--accent-amber)]" : ""}`;

  return (
    <form
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) onSave();
      }}
      onKeyDown={(e) => {
        if (e.key === "s" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.stopPropagation();
          if (canSave) onSave();
        }
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pb-4 pt-3">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {isNew ? "New MCP server" : draft.original?.name}
          </p>
          {filled && (
            <button
              type="button"
              onClick={() => setPasting((p) => !p)}
              aria-expanded={pasting}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ClipboardPaste size={13} />
              Paste JSON
            </button>
          )}
        </div>
        {!filled && <McpPasteField onUse={use} />}
        {problem && BLOCKED.includes(problem.kind) && (
          <McpBlockedNote problem={problem} runsCommand={stdio} host={host} onAllow={onAllow} />
        )}
        {missing && <p className={NOTE}>{problem.text}</p>}
        {problem?.kind === "differs" && <p className={NOTE}>{problem.text} Saving here changes it there too.</p>}
        {pasting && <McpPasteBox onClose={() => setPasting(false)} onUse={use} />}
        <div className={narrow ? "flex flex-wrap items-end gap-3" : "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3"}>
          <label className={`flex flex-col gap-1.5 ${narrow ? "min-w-[180px] flex-1" : "min-w-0"}`}>
            <span className={LABEL}>Name</span>
            <input
              value={draft.name}
              onPaste={pasteServer}
              onChange={(e) => set({ name: e.target.value.replace(/\s+/g, "-") })}
              placeholder="context7"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={shown?.field === "name" || undefined}
              className={fieldClass("name")}
            />
          </label>
          <SegmentedControl<McpTransport>
            value={draft.transport}
            options={TRANSPORTS}
            onChange={(transport) => set({ transport })}
            ariaLabel="How the agent reaches it"
          />
        </div>
        {stdio ? (
          <>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>Command</span>
              <input
                value={draft.command}
                onChange={(e) => set({ command: e.target.value })}
                onPaste={(e) => {
                  if (pasteServer(e)) return;
                  const text = e.clipboardData.getData("text");
                  const line = /\s/.test(text.trim()) ? fromCommandLine(text) : null;
                  if (!line) return;
                  e.preventDefault();
                  const pasted = withPasted(draft, { ...line, name: null, transport: "stdio", url: "", headers: [], others: 0 });
                  onChange({ ...pasted, env: [...draft.env, ...pasted.env] });
                }}
                placeholder="npx -y @upstash/context7-mcp"
                spellCheck={false}
                aria-invalid={shown?.field === "command" || undefined}
                className={fieldClass("command")}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>Arguments, one per line</span>
              <textarea
                value={draft.args}
                rows={Math.min(6, Math.max(2, draft.args.split("\n").length))}
                onChange={(e) => set({ args: e.target.value })}
                spellCheck={false}
                className={`${FIELD_CLASS} resize-y px-2.5 py-1.5 font-mono text-[12.5px]`}
              />
            </label>
            <McpEnvRows
              label="Environment"
              noun="variable"
              entries={draft.env}
              invalid={shown?.field === "env"}
              files={files}
              onChange={(env) => set({ env })}
            />
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>URL</span>
              <input
                value={draft.url}
                onChange={(e) => set({ url: e.target.value.trim() })}
                placeholder="https://mcp.example.com/mcp"
                spellCheck={false}
                aria-invalid={shown?.field === "url" || undefined}
                className={fieldClass("url")}
              />
            </label>
            <McpEnvRows
              label="Headers"
              noun="header"
              entries={draft.headers}
              invalid={shown?.field === "headers"}
              files={files}
              onChange={(headers) => set({ headers })}
            />
          </>
        )}
        <McpPlaceField draft={draft} hasProject={list.hasProject} projectLabel={projectLabel} onChange={set} />
        <McpAgentChips draft={draft} invalid={shown?.field === "agents"} onChange={(agents) => set({ agents })} />
        {shown && (
          <p role="alert" className="text-[11.5px] text-[var(--accent-amber-text)]">
            {shown.text}
          </p>
        )}
      </div>
      <div data-toast-floor className="flex shrink-0 items-center gap-2 border-t border-[var(--border)] px-4 py-2.5">
        <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--text-muted)]" title={savedIn(draft)}>
          {savedIn(draft)}
        </p>
        {dirty && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Unsaved</span>}
        {!isNew && (
          <button
            type="button"
            onClick={onRemove}
            title="Remove server"
            aria-label="Remove server"
            className="grid h-7 w-7 place-items-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red-text)]"
          >
            <Trash2 size={14} />
          </button>
        )}
        <button
          type="submit"
          disabled={!canSave}
          title={`Save (${SAVE_KEYS})`}
          className="flex items-center gap-1.5 rounded-md bg-[var(--accent-cyan)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--bg-primary)] transition-opacity hover:brightness-110 disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
          {!saving && <kbd className="font-sans text-[10.5px] font-medium opacity-70">{SAVE_KEYS}</kbd>}
        </button>
      </div>
    </form>
  );
}
