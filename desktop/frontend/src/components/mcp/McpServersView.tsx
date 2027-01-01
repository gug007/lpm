import { useCallback, useEffect, useRef, useState } from "react";
import { Plug } from "lucide-react";
import type { RunningAgent } from "../../agentRestarts";
import { toast } from "../../notifications/toast";
import { AGENT_LABEL, type McpAgent, type McpServerRow } from "../../mcpServers";
import { peerSlugOf } from "../../peer/markers";
import { peerAlias, usePeerState } from "../../peer/usePeerState";
import {
  getMcpServer,
  reloadMcpServers,
  removeMcpServer,
  saveMcpServer,
  setMcpServerEnabled,
  useMcpServers,
  useMcpServersFailure,
} from "../../store/mcpServers";
import { SkillsTabFrame } from "../commands/SkillsTabFrame";
import { TwoSides } from "../commands/TwoSides";
import { useUnsavedGuard } from "../commands/useUnsavedGuard";
import { copyText, revealInFinder } from "../files/fileActions";
import { EmptyState } from "../ui/EmptyState";
import { UnsavedChangesDialog } from "../ui/UnsavedChangesDialog";
import { McpConfirm, type McpConfirmState } from "./McpConfirm";
import {
  committedSecrets,
  draftInput,
  draftIssue,
  draftOf,
  isDirty,
  newDraft,
  rebased,
  sameEdit,
  type McpDraft,
} from "./mcpDraft";
import type { McpRowActions } from "./McpServerMenu";
import { McpServerForm } from "./McpServerForm";
import { McpServerList } from "./McpServerList";
import { McpServersHeader } from "./McpServersHeader";
import { sayChanged, serverReaches, switchReaches } from "./mcpRestart";
import { switchedText } from "./mcpText";

interface McpServersViewProps {
  projectName: string;
  projectLabel: string;
  visible: boolean;
}

const CHANGED_ELSEWHERE = "It changed in its file since you opened it, so nothing was saved. Here it is as it is now.";
const EDIT_KEPT = "It changed in its file since you opened it, so nothing was saved. Your edit is still here: save again to replace what's there now.";
const EDIT_KEPT_GONE = "It was removed from its file since you opened it, so nothing was saved. Your edit is still here: save again to add it back.";

const rowOf = (key: string) => `[data-mcp-row="${CSS.escape(key)}"] button`;

const rawText = (err: unknown) => String(err).replace(/^Error:\s*/, "");

function errorText(err: unknown): string {
  const text = rawText(err);
  return text === "modified" ? CHANGED_ELSEWHERE : text;
}

// The Skills tab's MCP servers: this project's and the global ones Claude Code
// and Codex start, each switchable, with a form to add or change one.
export function McpServersView({ projectName, projectLabel, visible }: McpServersViewProps) {
  const list = useMcpServers(projectName, visible);
  const failure = useMcpServersFailure(projectName);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<McpDraft | null>(null);
  const [confirm, setConfirm] = useState<McpConfirmState | null>(null);
  const latest = useRef(draft);
  latest.current = draft;
  const slug = peerSlugOf(projectName);
  const { state: peerState } = usePeerState();
  const host = slug ? peerAlias(peerState.peers, slug) : null;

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

  // The edit stays, over the server as its files hold it now.
  const keepEdit = async (key: string) => {
    const now = await reloadMcpServers(projectName);
    const there = !!now?.servers.some((r) => r.key === key);
    const form = there ? await getMcpServer(projectName, key).catch(() => null) : null;
    if (now && (form || !there)) setDraft((d) => d && rebased(d, form));
    toast.error(now && !there ? EDIT_KEPT_GONE : EDIT_KEPT);
  };

  const save = async (): Promise<{ was: string | null; is: string } | null> => {
    const sent = draft;
    if (!sent) return null;
    const input = draftInput(sent);
    try {
      await saveMcpServer(projectName, input);
    } catch (err) {
      if (rawText(err) === "modified" && sent.original) await keepEdit(sent.original.key);
      else toast.error(errorText(err));
      return null;
    }
    const had = sent.original;
    sayChanged(
      `Saved ${input.name}.`,
      serverReaches(projectName, [...new Set([...input.agents, ...(had?.agents ?? [])])], [input.group, had?.group ?? input.group]),
      true,
    );
    const is = `${input.group}:${input.name}`;
    const form = await getMcpServer(projectName, is).catch(() => null);
    const typed = !!latest.current && !sameEdit(latest.current, sent);
    // What was typed while it saved stays, as an edit of what's there now.
    setDraft((d) => (d && !sameEdit(d, sent) ? { ...d, original: form ?? d.original } : form && draftOf(form)));
    return typed ? null : { was: sent.original?.key ?? null, is };
  };

  const guard = useUnsavedGuard({
    dirty: !!draft && isDirty(draft),
    save,
    ready: async () => {
      const keys = draft ? committedSecrets(draft) : [];
      return keys.length === 0 || new Promise<boolean>((answer) => setConfirm({ kind: "secret", keys, answer }));
    },
  });

  if (!list) {
    return (
      <SkillsTabFrame>
        <McpServersHeader />
        <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[12px] text-[var(--text-muted)]">
          {failure ? `Couldn't read the MCP servers: ${failure}` : "Loading…"}
        </div>
      </SkillsTabFrame>
    );
  }

  const attempt = async (op: () => Promise<unknown>) => {
    try {
      await op();
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    }
  };

  // `before` are the agents the last switch left waiting for a restart.
  const switchTo = (row: McpServerRow, on: boolean, agent?: McpAgent, before: RunningAgent[] = []) =>
    void attempt(async () => {
      const next = await setMcpServerEnabled(projectName, row.key, on, agent ?? null);
      const now = next.servers.find((r) => r.key === row.key) ?? row;
      const reached = [...before, ...switchReaches(projectName, now, agent)];
      if (agent) {
        sayChanged(`${row.name} is ${on ? "on" : "off"} in ${AGENT_LABEL[agent]} in every project.`, reached, on);
        return;
      }
      const { title, description, still } = switchedText(now, on, host);
      sayChanged(title, reached, on, {
        description,
        actions: still.map((a) => ({
          label: `Turn off in ${AGENT_LABEL[a.agent]} too`,
          onClick: () => switchTo(now, false, a.agent, reached),
        })),
      });
    });

  const actions: McpRowActions = {
    open: (row) => {
      if (!row.editable) {
        toast.info(row.problem?.text ?? "lpm can't edit this server.");
        return;
      }
      guard.leave((saved) => void attempt(() => openKey(saved?.was === row.key ? saved.is : row.key)));
    },
    setOn: switchTo,
    remove: (row) => setConfirm({ kind: "remove", row }),
    reveal: (path) => void revealInFinder(path),
    copyJson: (row) =>
      void attempt(async () => {
        const form = await getMcpServer(projectName, row.key);
        await copyText(form.json, "Copied JSON");
      }),
  };

  const editing = draft?.original ? list.servers.find((r) => r.key === draft.original?.key) : undefined;

  const removeRow = (row: McpServerRow) =>
    void attempt(async () => {
      const base = Object.fromEntries(row.sources.map((s) => [s.id, s.fingerprint]));
      await removeMcpServer(projectName, row.key, base);
      if (draft?.original?.key === row.key) setDraft(null);
      sayChanged(`Removed ${row.name}.`, serverReaches(projectName, row.agents.map((a) => a.agent), [row.group]), false);
    });

  return (
    <SkillsTabFrame>
      <McpServersHeader />
      {list.unsupported ? (
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto">
          <EmptyState icon={<Plug size={20} />} title="Not on this computer" body={list.unsupported} />
        </div>
      ) : (
        <TwoSides
          open={draft && (draft.original?.key ?? "new")}
          rowOf={rowOf}
          backLabel="All servers"
          dirty={!!draft && isDirty(draft)}
          onBack={() => guard.leave(() => setDraft(null))}
          list={() => (
            <McpServerList
              list={list}
              projectLabel={projectLabel}
              query={query}
              selectedKey={draft?.original?.key ?? null}
              actions={actions}
              onQuery={setQuery}
              onNew={(group) => guard.leave(() => setDraft({ ...newDraft(list.hasProject), group }))}
            />
          )}
        >
          {draft ? (
            <McpServerForm
              key={draft.original?.key ?? "new"}
              draft={draft}
              list={list}
              projectLabel={projectLabel}
              host={host}
              saving={guard.saving}
              onChange={setDraft}
              onSave={guard.save}
              onRemove={() => editing && actions.remove(editing)}
              onAllow={() => editing && actions.setOn(editing, true)}
            />
          ) : (
            <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto">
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
        </TwoSides>
      )}
      <UnsavedChangesDialog
        open={guard.asking && draft !== null}
        name={draft?.original?.name ?? null}
        noun="server"
        blocked={(draft && draftIssue(draft, list)?.text) ?? null}
        onCancel={guard.cancel}
        onDiscard={guard.discard}
        onSave={guard.saveAndLeave}
      />
      <McpConfirm
        confirm={confirm}
        host={host}
        onCancel={() => {
          setConfirm(null);
          if (confirm?.kind === "secret") confirm.answer(false);
        }}
        onConfirm={(c) => {
          setConfirm(null);
          if (c.kind === "remove") removeRow(c.row);
          else c.answer(true);
        }}
      />
    </SkillsTabFrame>
  );
}
