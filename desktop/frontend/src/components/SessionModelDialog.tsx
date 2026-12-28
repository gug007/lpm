import { useState } from "react";
import { machineOf } from "../agentModelCatalogLoad";
import { EMPTY_PICK } from "../agentModelSwitch";
import { changeCommands, changeSessions, type SessionChange } from "../changeSessions";
import { useAgentModelCatalog } from "../hooks/useAgentModelCatalog";
import { useSessionRuns } from "../hooks/useSessionRuns";
import { isImeComposing } from "../imeComposing";
import { plural } from "../projectArchive";
import { useAppStore } from "../store/app";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { closeSessionModel, type ProjectSessions } from "../store/sessionModelQuestion";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { SessionModelList } from "./SessionModelList";
import { SessionModelPicker, ultracodeToSend, type SessionPick } from "./SessionModelPicker";
import { TEXT_ACTION } from "./ui/buttons";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { SegmentedControl } from "./ui/SegmentedControl";

const KINDS = [
  { value: "pick", label: "Model and level" },
  { value: "command", label: "Command" },
] as const;

function confirmLabel(kind: SessionChange["kind"], count: number): string {
  if (kind === "command") return count === 0 ? "Send" : `Send to ${plural(count, "session")}`;
  return count === 0 ? "Change" : `Change ${plural(count, "session")}`;
}

/** Changes the model, the level, or types one command, in every ticked Claude
 *  session of the projects asked for. */
export function SessionModelDialog({
  projectNames,
  asked,
}: {
  projectNames: string[];
  asked: ProjectSessions[];
}) {
  const projects = useAppStore((s) => s.projects);
  const first = asked[0].projectName;
  useAgentModelCatalog(first);
  const byProject = useProjectClaudeTabs((s) => s.byProject);
  // A tab can close while this is open.
  const live = asked
    .map((p) => ({ ...p, ids: p.ids.filter((id) => byProject[p.projectName]?.ids.includes(id)) }))
    .filter((p) => p.ids.length > 0);
  const tabs = live.flatMap((p) => p.ids.map((id) => ({ projectName: p.projectName, id })));
  const runOf = useSessionRuns(asked);
  const [ticks, setTicks] = useState(() => tabs.map((t) => t.id));
  const ticked = tabs.map((t) => t.id).filter((id) => ticks.includes(id));
  const [kind, setKind] = useState<SessionChange["kind"]>("pick");
  const [picked, setPicked] = useState<SessionPick>({ pick: EMPTY_PICK, ultracode: "" });
  const [text, setText] = useState("");

  const runs = ticked.map(runOf);
  const change: SessionChange =
    kind === "pick" ? { kind, pick: picked.pick, ultracode: ultracodeToSend(picked, runs) } : { kind, text };
  const unopened = projectNames.filter((name) => !(name in byProject)).length;
  const all = ticked.length === tabs.length;
  const ready = ticked.length > 0 && changeCommands(change).length > 0;
  const toggle = (id: string) =>
    setTicks((was) => (was.includes(id) ? was.filter((t) => t !== id) : [...was, id]));
  const toggleAll = (ids: string[], on: boolean) =>
    setTicks((was) => [...was.filter((t) => !ids.includes(t)), ...(on ? ids : [])]);
  const confirm = () => {
    if (!ready) return;
    closeSessionModel();
    void changeSessions(
      tabs.filter((t) => ticked.includes(t.id)),
      change,
    );
  };

  return (
    <ConfirmDialog
      open
      title={kind === "command" ? "Send a command" : "Change model and level"}
      widthClassName="w-[820px] max-w-[calc(100vw-32px)]"
      body={
        <div className="mt-3 grid grid-cols-2 items-start gap-5">
          <div className="min-w-0">
            <div className="flex h-7 items-center justify-between">
              <span className="text-xs">
                {ticked.length} of {plural(tabs.length, "session")}
              </span>
              <button type="button" onClick={() => setTicks(all ? [] : tabs.map((t) => t.id))} className={TEXT_ACTION}>
                {all ? "Select none" : "Select all"}
              </button>
            </div>
            <div className="mt-2 max-h-[50vh] divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]">
              {live.map((p) => (
                <SessionModelList
                  key={p.projectName}
                  project={p}
                  heading={displayNameForProjectName(p.projectName, projects)}
                  ticked={ticked}
                  runOf={runOf}
                  onToggle={toggle}
                  onToggleAll={toggleAll}
                />
              ))}
            </div>
            {unopened > 0 && (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Not listed: {plural(unopened, "project")} not open in this window.
              </p>
            )}
          </div>
          <div className="min-w-0">
            <SegmentedControl value={kind} options={KINDS} onChange={setKind} fullWidth compact ariaLabel="What to change" />
            {/* Both share one cell, so the window keeps its size and the tabs stay under the pointer. */}
            <div className="mt-2 grid">
              <div className={`col-start-1 row-start-1 min-w-0 ${kind === "pick" ? "" : "invisible"}`}>
                <SessionModelPicker
                  machine={machineOf(first)}
                  chosen={picked}
                  runs={runs}
                  onChange={setPicked}
                />
              </div>
              {kind === "command" && (
                <div className="col-start-1 row-start-1 min-w-0">
                  <input
                    autoFocus
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isImeComposing(e)) confirm();
                    }}
                    aria-label="Command"
                    placeholder="/compact"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--text-muted)]"
                  />
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    Goes to every ticked session as if you typed it there.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      }
      confirmLabel={confirmLabel(kind, ticked.length)}
      confirmDisabled={!ready}
      onConfirm={confirm}
      onCancel={closeSessionModel}
    />
  );
}
