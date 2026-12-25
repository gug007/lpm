import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "../../notifications/toast";
import {
  allCommands,
  commandKey,
  commandRef,
  type CommandRef,
  type CommandScope,
  type LpmCommand,
  type OtherSkill,
  sameCommand,
  scopeList,
} from "../../lpmCommands";
import { useCommandsOpen } from "../../store/commandsOpen";
import { useSkillsUnsaved } from "../../store/skillsUnsaved";
import { useToolkitOpen } from "../../store/toolkitOpen";
import {
  convertSkill,
  createLpmCommandFolder,
  deleteLpmCommandFolder,
  importLpmCommands,
  moveOtherSkill,
  renameLpmCommandFolder,
  saveLpmCommand,
  useLpmCommandLists,
  useLpmCommandsFailure,
  useLpmCommandsStore,
} from "../../store/lpmCommands";
import { copyText, revealInFinder } from "../files/fileActions";
import { UnsavedChangesDialog } from "../ui/UnsavedChangesDialog";
import {
  type DraggedFolder,
  folderDrop,
  folderParent,
  type FolderKey,
  heldCount,
  parseFolderKey,
} from "./commandFolders";
import { CommandEditor } from "./CommandEditor";
import { CommandOtherView } from "./CommandOtherView";
import { CommandsConfirm, type Confirm } from "./CommandsConfirm";
import { CommandsHeader } from "./CommandsHeader";
import { CommandTree } from "./CommandTree";
import {
  type Draft,
  draftAfterFolderMove,
  draftOf,
  draftProblem,
  findOther,
  isDirty,
  newDraft,
  otherDrop,
  otherKey,
  type OtherPlace,
  type OtherSpot,
  type SkillRowActions,
} from "./commandsModel";
import { refAfterSave, type SavedSkill, skillAfterSave } from "./savedSkill";
import { canOpenSkillFile, canRevealSkillFile } from "./skillFile";
import { skillOps } from "./skillOps";
import { SkillsDnd } from "./SkillsDnd";
import { SkillsEmpty } from "./SkillsEmpty";
import { SkillsReadFailed } from "./SkillsReadFailed";
import { SkillsTabFrame } from "./SkillsTabFrame";
import type { SkillMenuActions } from "./skillTreeContext";
import { loadSkillSort, saveSkillSort, type SkillSort } from "./skillUsage";
import { TwoSides } from "./TwoSides";
import { useSkillFiles } from "./useSkillFiles";
import { useUnsavedGuard } from "./useUnsavedGuard";

export interface CommandsViewProps {
  tabId: string;
  projectName: string;
  projectLabel: string;
  visible: boolean;
  // The tab is in view in the focused pane.
  focused: boolean;
}

const NO_PICKS: ReadonlySet<string> = new Set();
const rowOf = (key: string) => `[data-skill-row="${CSS.escape(key)}"]`;

// The Skills tab (`kind: "commands"`, like the memory and automations tabs):
// this project's lpm skills and the global ones as one tree of folders,
// with an editor for the one picked. Typing `/name` in an agent's input runs one.
export function CommandsView({ tabId, projectName, projectLabel, visible, focused }: CommandsViewProps) {
  const lists = useLpmCommandLists(projectName, visible);
  const failure = useLpmCommandsFailure(projectName);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [viewing, setViewing] = useState<OtherPlace | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [sort, setSort] = useState<SkillSort>(loadSkillSort);
  const [picked, setPicked] = useState<ReadonlySet<string>>(NO_PICKS);
  const files = useSkillFiles(projectName);
  const pendingDraft = useCommandsOpen((s) => (s.draft?.project === projectName ? s.draft.seq : null));
  const dirty = !!draft && !!lists && isDirty(draft, lists);
  const latest = useRef(draft);
  latest.current = draft;

  const attempt = async (op: () => Promise<unknown>) => {
    try {
      await op();
      return true;
    } catch (err) {
      toast.error(String(err));
      return false;
    }
  };

  const save = async (): Promise<SavedSkill | null> => {
    const sent = draft;
    if (!sent) return null;
    const { original, ...input } = sent;
    let typed = false;
    const wrote = await attempt(async () => {
      const next = await saveLpmCommand(projectName, input, original);
      typed = latest.current !== sent;
      const saved = allCommands(next).find((c) => sameCommand(c, input));
      // What was typed while it saved stays, as an edit of what's there now.
      setDraft((d) => (d === sent ? (saved ? draftOf(saved) : null) : d && { ...d, original: commandRef(input) }));
    });
    return wrote && !typed ? { was: original, is: commandRef(input) } : null;
  };

  const guard = useUnsavedGuard({ dirty, save });
  const { leave } = guard;

  // Save as skill, from an input: a new skill holding that prompt, beside
  // the one open.
  useEffect(() => {
    if (pendingDraft === null || !lists) return;
    const body = useCommandsOpen.getState().takeDraft(projectName);
    if (body === null) return;
    leave(() => {
      setViewing(null);
      setDraft((open) => newDraft(open, lists, body));
    });
  }, [pendingDraft, lists, projectName, leave]);

  // An untouched editor follows its file when the list is read again (a phone
  // or another window changed it), and closes once the file is gone.
  useEffect(() => {
    if (!lists || !draft?.original || isDirty(draft, lists)) return;
    const saved = allCommands(lists).find((c) => sameCommand(c, draft.original));
    if (!saved) setDraft(null);
  }, [lists, draft]);

  // Picks of skills that moved or went away let go.
  useEffect(() => {
    if (!lists || picked.size === 0) return;
    const there = new Set(allCommands(lists).map(commandKey));
    if ([...picked].some((key) => !there.has(key))) setPicked(new Set([...picked].filter((key) => there.has(key))));
  }, [lists, picked]);

  useEffect(() => {
    useSkillsUnsaved.getState().set(tabId, dirty);
  }, [tabId, dirty]);
  useEffect(() => () => useSkillsUnsaved.getState().set(tabId, false), [tabId]);

  const retry = useCallback(() => void useLpmCommandsStore.getState().load(projectName), [projectName]);
  if (!lists) {
    if (failure !== null) return <SkillsReadFailed projectName={projectName} message={failure} onRetry={retry} />;
    return <div className="flex h-full items-center justify-center bg-[var(--bg-primary)] text-[12px] text-[var(--text-muted)]">Loading…</div>;
  }

  const hasProject = lists.project !== null;
  const other = viewing ? findOther(lists, viewing) : null;
  const ops = skillOps({ projectName, lists, draft, setDraft });
  const pickedSkills = () => allCommands(lists).filter((c) => picked.has(commandKey(c)));

  // Opens `c`, as it is once `saved` is in place.
  const openSkill = (c: CommandRef, saved: SavedSkill | null) => {
    const now = skillAfterSave(projectName, c, saved);
    if (!now) return;
    setViewing(null);
    setDraft(draftOf(now));
  };

  const moveOther = (scope: CommandScope, name: string, spot: OtherSpot) => {
    void attempt(() => moveOtherSkill(projectName, scope, name, spot.folder, spot.root));
  };

  const dropOther = (skill: OtherSkill, scope: CommandScope, key: FolderKey, intoGroup: boolean) => {
    const spot = otherDrop(skill, scope, key, intoGroup);
    const crossing = parseFolderKey(key)?.scope !== scope;
    if (!spot) {
      if (crossing) toast.info("This skill stays in its own list.");
      return;
    }
    moveOther(scope, skill.name, spot);
    if (crossing) {
      toast.info(`Moved to ${spot.folder} in ${scope === "project" ? "This project" : "Global"}, its own list.`);
    }
  };

  const renameFolder = (scope: CommandScope, name: string, newName: string) =>
    void attempt(async () => {
      await renameLpmCommandFolder(projectName, scope, name, newName);
      setDraft((d) => d && draftAfterFolderMove(d, scope, name, newName));
    });

  const deleteFolder = (scope: CommandScope, name: string) =>
    void attempt(async () => {
      await deleteLpmCommandFolder(projectName, scope, name);
      setDraft((d) => d && draftAfterFolderMove(d, scope, name, folderParent(name)));
    });

  const dropFolder = (folder: DraggedFolder, key: FolderKey) => {
    const to = folderDrop(folder, key);
    if (to) renameFolder(folder.scope, folder.name, to);
    else if (parseFolderKey(key)?.scope !== folder.scope) toast.info("A folder stays in its own list.");
  };

  const convert = (scope: CommandScope, named: string, toLpm: boolean) =>
    leave((saved) =>
      void attempt(async () => {
        const name = saved?.was?.scope === scope && saved.was.name === named ? saved.is.name : named;
        const next = await convertSkill(projectName, scope, name, toLpm);
        const made = toLpm ? scopeList(next, scope)?.commands.find((c) => c.name === name) : null;
        setViewing(toLpm ? null : { scope, name });
        setDraft(made ? draftOf(made) : null);
      }),
    );

  const actions: SkillRowActions = {
    onSelectOther: (scope, skill) =>
      leave(() => {
        setDraft(null);
        setViewing({ scope, name: skill.name });
      }),
    onConvert: convert,
    onOpenInAgentSetup: (skill) => useToolkitOpen.getState().request(projectName, skill.path),
    onMoveOther: moveOther,
    foldersOf: (scope) => scopeList(lists, scope)?.folders ?? [],
  };

  const menu: SkillMenuActions = {
    lists,
    canOpen: (c) => !!c.path && canOpenSkillFile(files.reachOf(c.path, c.scope)),
    canReveal: (c) => !!c.path && canRevealSkillFile(files.reachOf(c.path, c.scope)),
    copyName: (c) => void copyText(`/${c.name}`),
    duplicate: (c) =>
      leave(
        (saved) =>
          void attempt(async () => {
            const made = await ops.duplicate(skillAfterSave(projectName, c, saved) ?? c);
            if (made) openSkill(made, null);
          }),
      ),
    move: (cs, to) =>
      void ops.move(cs, to).then((landed) => {
        if (cs.length > 1) setPicked(new Set(landed));
      }),
    copyTo: (cs, scope) => void ops.copyTo(cs, scope),
    keepOut: (cs, keep) => void ops.keepOut(cs, keep),
    reveal: (c) => c.path && void revealInFinder(c.path),
    open: (c) => c.path && files.open(c.path),
    convert: (c) => convert(c.scope, c.name, false),
    remove: (cs) => setConfirm({ kind: "delete", targets: cs.map(commandRef) }),
  };

  // A skill dragged from among the picked ones takes them all along.
  const dragGroup = (c: LpmCommand) => (picked.size > 1 && picked.has(commandKey(c)) ? pickedSkills() : [c]);

  const viewed = other && viewing ? otherKey(viewing.scope, other.name) : null;
  const open = draft ? (draft.original ? commandKey(draft.original) : "new") : viewed;

  return (
    <SkillsTabFrame>
      <CommandsHeader
        hasProject={hasProject}
        onImport={(scope) =>
          void attempt(async () => {
            const n = await importLpmCommands(projectName, scope);
            if (n === 0) toast.info("Nothing new to import.");
            else toast.success(`Imported ${n} ${n === 1 ? "skill" : "skills"}.`);
          })
        }
      />
      <SkillsDnd groupOf={dragGroup} onSkills={menu.move} onOther={dropOther} onFolder={dropFolder}>
        <TwoSides
          open={open}
          rowOf={rowOf}
          backLabel="All skills"
          dirty={dirty}
          onBack={() =>
            leave(() => {
              setDraft(null);
              setViewing(null);
            })
          }
          list={(hidden) => (
            <CommandTree
              lists={lists}
              projectName={projectName}
              projectLabel={projectLabel}
              query={query}
              selectedKey={draft?.original ? open : viewed}
              visible={visible}
              focused={focused && !hidden}
              sort={sort}
              picked={picked}
              unsavedKey={dirty && draft?.original ? commandKey(draft.original) : null}
              menu={menu}
              onQuery={setQuery}
              onSort={(next) => {
                setSort(next);
                saveSkillSort(next);
              }}
              onPicked={setPicked}
              onSelect={(c) => leave((saved) => openSkill(c, saved))}
              actions={actions}
              onNew={(where) =>
                leave(() => {
                  setViewing(null);
                  setDraft(newDraft(where ?? draft, lists));
                })
              }
              onCreateFolder={(scope, name) => void attempt(() => createLpmCommandFolder(projectName, scope, name))}
              onRenameFolder={renameFolder}
              onDeleteFolder={(scope, name) => {
                const list = scopeList(lists, scope);
                setConfirm({ kind: "folder", scope, name, count: list ? heldCount(list, name) : 0 });
              }}
            />
          )}
        >
          {draft ? (
            <CommandEditor
              key={draft.original ? commandKey(draft.original) : "new"}
              draft={draft}
              lists={lists}
              projectName={projectName}
              projectLabel={projectLabel}
              files={files}
              saving={guard.saving}
              onChange={setDraft}
              onSave={guard.save}
              onDelete={() => draft.original && setConfirm({ kind: "delete", targets: [draft.original] })}
            />
          ) : other && viewing ? (
            <CommandOtherView
              skill={other}
              scope={viewing.scope}
              lists={lists}
              projectLabel={projectLabel}
              files={files}
              onMove={(spot) => moveOther(viewing.scope, other.name, spot)}
              onConvert={() => convert(viewing.scope, other.name, true)}
              onOpenInAgentSetup={() => actions.onOpenInAgentSetup(other)}
            />
          ) : (
            <SkillsEmpty none={allCommands(lists).length === 0} />
          )}
        </TwoSides>
      </SkillsDnd>
      <UnsavedChangesDialog
        open={guard.asking && draft !== null}
        name={draft?.original ? `/${draft.original.name}` : null}
        noun="skill"
        blocked={draft && draftProblem(draft, lists)}
        onCancel={guard.cancel}
        onDiscard={guard.discard}
        onSave={guard.saveAndLeave}
      />
      <CommandsConfirm
        confirm={confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={(c) => {
          setConfirm(null);
          if (c.kind === "delete") {
            setPicked(NO_PICKS);
            void ops.remove(c.targets);
          } else deleteFolder(c.scope, c.name);
        }}
      />
    </SkillsTabFrame>
  );
}
