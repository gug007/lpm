import { useCallback, useEffect, useState } from "react";
import { Plug } from "lucide-react";
import { toast } from "../../notifications/toast";
import type { McpGroup, McpServerRow } from "../../mcpServers";
import {
  getMcpServer,
  reloadMcpServers,
  removeMcpServer,
  saveMcpServer,
  setMcpServerEnabled,
  useMcpServers,
  useMcpServersFailure,
} from "../../store/mcpServers";
import { copyText, revealInFinder } from "../files/fileActions";
import { EmptyState } from "../ui/EmptyState";
import { McpConfirm, type McpConfirmState } from "./McpConfirm";
import { committedSecrets, draftInput, draftOf, isDirty, newDraft, type McpDraft } from "./mcpDraft";
import type { McpRowActions } from "./McpServerMenu";
import { McpServerForm } from "./McpServerForm";
import { McpServerList } from "./McpServerList";
import { McpServersHeader } from "./McpServersHeader";

interface McpServersViewProps {
  projectName: string;
  projectLabel: string;
  visible: boolean;
}

const CHANGED_ELSEWHERE = "It changed in its file since you opened it, so nothing was saved. Here it is as it is now.";

function errorText(err: unknown): string {
  const text = String(err).replace(/^Error:\s*/, "");
  return text === "modified" ? CHANGED_ELSEWHERE : text;
}

function restartHint(group: McpGroup): string {
  return group === "project" ? "Restart the agents in this project to use it." : "Restart your agents to use it.";
}

// The Skills tab's MCP servers: this project's and the global ones Claude Code
// and Codex start, each switchable, with a form to add or change one.
export function McpServersView({ projectName, projectLabel, visible }: McpServersViewProps) {
  const list = useMcpServers(projectName, visible);
  const failure = useMcpServersFailure(projectName);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<McpDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<McpConfirmState | null>(null);

  const openKey = useCallback(
    async (key: string) => {
      const form = await getMcpServer(projectName, key);
      setDraft(draftOf(form));
    },
    [projectName],
  );

  // An untouched form follows its server when the list is read again (an
  // agent, a phone or a paired computer changed it), and closes once it's gone.
  useEffect(() => {
    if (!list || !draft?.original || isDirty(draft)) return;
    const original = draft.original;
    const row = list.servers.find((r) => r.key === original.key);
    if (!row) {
      setDraft(null);
      return;
    }
    const moved =
      row.sources.length !== Object.keys(original.base).length ||
      row.sources.some((s) => original.base[s.id] !== s.fingerprint);
    if (moved) openKey(original.key).catch(() => setDraft(null));
  }, [list, draft, openKey]);

  if (!list) {
    return (
      <div className="flex h-full flex-col bg-[var(--bg-primary)]">
        <McpServersHeader />
        <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[12px] text-[var(--text-muted)]">
          {failure ? `Couldn't read the MCP servers: ${failure}` : "Loading…"}
        </div>
      </div>
    );
  }

  const guard = (next: () => void) => {
    if (draft && isDirty(draft)) setConfirm({ kind: "discard", then: next });
    else next();
  };

  const attempt = async (op: () => Promise<unknown>) => {
    try {
      await op();
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    }
  };

  const write = async (d: McpDraft) => {
    setSaving(true);
    const input = draftInput(d);
    try {
      await saveMcpServer(projectName, input);
      toast.success(`Saved ${input.name}. ${restartHint(input.group)}`);
      await openKey(`${input.group}:${input.name}`).catch(() => setDraft(null));
    } catch (err) {
      toast.error(errorText(err));
      if (errorText(err) === CHANGED_ELSEWHERE && d.original) {
        await reloadMcpServers(projectName);
        await openKey(d.original.key).catch(() => setDraft(null));
      }
    }
    setSaving(false);
  };

  const save = () => {
    if (!draft) return;
    const secrets = committedSecrets(draft);
    if (secrets.length > 0) setConfirm({ kind: "secret", keys: secrets, then: () => void write(draft) });
    else void write(draft);
  };

  const actions: McpRowActions = {
    open: (row) => {
      if (!row.editable) {
        toast.info(row.problem?.text ?? "lpm can't edit this server.");
        return;
      }
      guard(() => void attempt(() => openKey(row.key)));
    },
    setOn: (row, on, agent) =>
      void attempt(async () => {
        await setMcpServerEnabled(projectName, row.key, on, agent ?? null);
        const where = agent || row.everywhere ? "in every project" : "in this project";
        toast.success(`${row.name} is ${on ? "on" : "off"} ${where}. Restart agents to pick it up.`);
      }),
    remove: (row) => setConfirm({ kind: "remove", row }),
    reveal: (path) => void revealInFinder(path),
    copyJson: (row) =>
      void attempt(async () => {
        const form = await getMcpServer(projectName, row.key);
        await copyText(form.json, "Copied JSON");
      }),
  };

  const removeRow = (row: McpServerRow) =>
    void attempt(async () => {
      const base = Object.fromEntries(row.sources.map((s) => [s.id, s.fingerprint]));
      await removeMcpServer(projectName, row.key, base);
      if (draft?.original?.key === row.key) setDraft(null);
      toast.success(`Removed ${row.name}.`);
    });

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-primary)]">
      <McpServersHeader />
      {list.unsupported ? (
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto">
          <EmptyState icon={<Plug size={20} />} title="Not on this computer" body={list.unsupported} />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)]">
          <McpServerList
            list={list}
            projectLabel={projectLabel}
            query={query}
            selectedKey={draft?.original?.key ?? null}
            actions={actions}
            onQuery={setQuery}
            onNew={(group) => guard(() => setDraft({ ...newDraft(list.hasProject), group }))}
          />
          {draft ? (
            <McpServerForm
              key={draft.original?.key ?? "new"}
              draft={draft}
              list={list}
              projectLabel={projectLabel}
              saving={saving}
              onChange={setDraft}
              onSave={save}
              onRemove={() => {
                const row = list.servers.find((r) => r.key === draft.original?.key);
                if (row) setConfirm({ kind: "remove", row });
              }}
            />
          ) : (
            <div className="flex min-h-0 items-start justify-center overflow-y-auto">
              <EmptyState
                icon={<Plug size={20} />}
                title={list.servers.length === 0 ? "Give your agents more tools" : "Pick a server"}
                body={
                  list.servers.length === 0
                    ? "An MCP server adds tools an agent can use: docs, a database, a design file. Press New, or paste a server's JSON from its README."
                    : "Or press New. The switch turns a server off in this project without removing it."
                }
              />
            </div>
          )}
        </div>
      )}
      <McpConfirm
        confirm={confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={(c) => {
          setConfirm(null);
          if (c.kind === "remove") removeRow(c.row);
          else c.then();
        }}
      />
    </div>
  );
}
