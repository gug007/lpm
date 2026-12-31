import { useEffect, useState } from "react";
import { toast } from "../notifications/toast";
import { DeleteMemorySession, RenameMemorySession, WriteMemorySession } from "../../bridge/commands";
import type { MemorySession } from "../types";
import { useAppStore } from "../store/app";
import { useMemoryTabs } from "../hooks/useMemoryTabs";
import { useNow } from "../hooks/useNow";
import { useContentZoom } from "../hooks/useContentZoom";
import { memorySlug } from "../memorySlug";
import { MemoryCreateForm } from "./MemoryCreateForm";
import { MemoryEditor } from "./MemoryEditor";
import { MemoryRenameDialog } from "./MemoryRenameDialog";
import { MemorySessionList } from "./MemorySessionList";
import { MessageMarkdown } from "./MessageMarkdown";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { MemoryEmptyState } from "./memory/MemoryEmptyState";
import { MemoryToolbar } from "./memory/MemoryToolbar";
import { MemoryUnavailable } from "./memory/MemoryUnavailable";
import { SessionTabs } from "./memory/SessionTabs";
import { SharedMemoryNote } from "./memory/SharedMemoryNote";
import { useMemoryEdit } from "./memory/useMemoryEdit";
import { useMemoryFolder } from "./memory/useMemoryFolder";

interface MemoryViewProps {
  projectName: string;
  visible: boolean;
  // The pane owns the zoom shortcuts only while it has focus, so ⌘+/⌘− still
  // resize the terminal font from anywhere else.
  focused: boolean;
  // Session another surface (the composer's memory list) asked to show. `seq`
  // rises on every request so picking the same session twice jumps again.
  target?: { name: string; seq: number } | null;
}

const ZOOM_KEY = "lpm.memory-zoom";

type View = { kind: "list" } | { kind: "detail"; name: string } | { kind: "create" };

const SKELETON = (title: string) =>
  `# ${title}\n\n## Goal\n\n\n## Current state\n\n\n## Timeline\n`;

// The session-memory tab (`kind: "memory"`, like the review tab): browses and
// edits the project's shared agent session memory in ~/.lpm/memory/<project>/.
// Agents write the same files, so saves are compare-and-swap and the list
// follows the memory watcher. A duplicate shows its original's memory — the
// backend decides that, so the folder it answers with names the owner.
export function MemoryView({ projectName, visible, focused, target }: MemoryViewProps) {
  const { sessions, owner, loaded, error, refresh } = useMemoryFolder(projectName, visible);
  const [view, setView] = useState<View>({ kind: "list" });
  const [newTitle, setNewTitle] = useState("");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MemorySession | null>(null);
  const [pendingRename, setPendingRename] = useState<MemorySession | null>(null);
  const zoom = useContentZoom(visible && focused, ZOOM_KEY);
  const tabs = useMemoryTabs(projectName);
  const sshHost = useAppStore((s) => {
    const project = s.projects.find((p) => p.name === projectName);
    return project?.isRemote ? project.sshHost || "another computer" : "";
  });
  useNow(visible, 30000);

  const shared = owner !== "" && owner !== projectName;
  const ownerLabel = useAppStore((s) =>
    shared ? s.projects.find((p) => p.name === owner)?.label?.trim() || owner : "",
  );

  const detail = view.kind === "detail" ? sessions.find((s) => s.name === view.name) : undefined;
  const { edit, saving, start: startEdit, stop: stopEdit, ...editing } = useMemoryEdit(projectName, detail, refresh);

  useEffect(() => {
    if (!target) return;
    stopEdit();
    setView({ kind: "detail", name: target.name });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request moves the page
  }, [target]);

  const create = async () => {
    const name = memorySlug(newTitle);
    if (!name) return;
    if (sessions.some((s) => s.name === name)) {
      setView({ kind: "detail", name });
      setNewTitle("");
      return;
    }
    setCreating(true);
    try {
      await WriteMemorySession(projectName, name, SKELETON(newTitle.trim()), undefined);
      await refresh();
      setNewTitle("");
      setView({ kind: "detail", name });
    } catch (err) {
      toast.error(`Couldn't create memory: ${String(err)}`);
    } finally {
      setCreating(false);
    }
  };

  const backToList = () => {
    stopEdit();
    setView({ kind: "list" });
  };

  // Renaming the session the pane is showing has to carry the view with it —
  // the old name now names nothing, and the detail would read as removed.
  const confirmRename = async (name: string) => {
    if (!pendingRename) return;
    const from = pendingRename.name;
    setPendingRename(null);
    try {
      await RenameMemorySession(projectName, from, name);
      if (view.kind === "detail" && view.name === from) setView({ kind: "detail", name });
      await refresh();
    } catch (err) {
      toast.error(`Couldn't rename memory: ${String(err)}`);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const gone = pendingDelete;
    setPendingDelete(null);
    try {
      await DeleteMemorySession(projectName, gone.name);
      if (view.kind === "detail" && view.name === gone.name) backToList();
      await refresh();
    } catch (err) {
      toast.error(`Couldn't delete memory: ${String(err)}`);
    }
  };

  const unavailable = view.kind !== "create" && !detail && (error !== "" || sshHost !== "");
  const empty = view.kind === "list" && sessions.length === 0;
  const kept = detail && tabs.get(detail.name);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-primary)]">
      {!empty && !unavailable && (
        <MemoryToolbar
          projectName={projectName}
          view={view.kind}
          count={sessions.length}
          sharedWith={shared ? ownerLabel : ""}
          detail={detail}
          editing={edit !== null}
          zoom={zoom}
          onBack={backToList}
          onCreate={() => setView({ kind: "create" })}
          onRename={setPendingRename}
          onEdit={startEdit}
          onDelete={setPendingDelete}
        />
      )}

      {unavailable && <MemoryUnavailable sshHost={sshHost} error={error} onRetry={() => void refresh()} />}

      {empty && loaded && !unavailable && (
        <MemoryEmptyState onCreate={() => setView({ kind: "create" })} />
      )}

      {view.kind === "list" && sessions.length > 0 && !unavailable && (
        <MemorySessionList
          sessions={sessions}
          tabs={tabs}
          zoom={zoom}
          query={query}
          onQuery={setQuery}
          onOpen={(name) => setView({ kind: "detail", name })}
          onRename={setPendingRename}
          onDelete={setPendingDelete}
        />
      )}

      {view.kind === "detail" && !detail && loaded && !unavailable && (
        <div className="flex min-h-0 flex-1 items-center justify-center px-6 pb-16 text-sm text-[var(--text-muted)]">
          This session was removed.
        </div>
      )}

      {kept && !edit && <SessionTabs tabs={kept} className="shrink-0 border-b border-[var(--border)] px-4 py-1.5" />}

      {detail && !edit && (
        <div
          className="min-h-0 flex-1 cursor-text overflow-y-auto"
          onDoubleClick={() => startEdit(detail)}
          ref={zoom.surfaceRef}
        >
          <div className="mx-auto max-w-2xl px-8 py-6" style={{ zoom: zoom.zoom }}>
            <MessageMarkdown text={detail.content} />
          </div>
        </div>
      )}

      {edit && (
        <MemoryEditor
          edit={edit}
          saving={saving}
          zoom={zoom.zoom}
          onChange={editing.change}
          onCancel={stopEdit}
          onSave={() => void editing.save()}
          onAddMine={() => void editing.addMine()}
        />
      )}

      {view.kind === "create" && (
        <MemoryCreateForm
          title={newTitle}
          slug={memorySlug(newTitle)}
          owner={owner || projectName}
          saving={creating}
          onChange={setNewTitle}
          onSubmit={() => void create()}
        />
      )}

      <MemoryRenameDialog
        open={pendingRename !== null}
        currentName={pendingRename?.name ?? ""}
        taken={sessions.map((s) => s.name)}
        onCancel={() => setPendingRename(null)}
        onSubmit={(name) => void confirmRename(name)}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete session?"
        body={
          <>
            <span className="font-medium text-[var(--text-primary)]">
              {pendingDelete?.title}
            </span>{" "}
            will be gone for good — agents won't be able to pick this work up
            again.
            <SharedMemoryNote projectName={projectName} />
          </>
        }
        confirmLabel="Delete"
        variant="destructive"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
