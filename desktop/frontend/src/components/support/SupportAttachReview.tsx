import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { ReadAppLog, ReadConfig, ReadFile, ReadLogFile, SaveSupportAttachment } from "../../../bridge/commands";
import { basename } from "../../path";
import { plural } from "../../projectArchive";
import { useAppStore } from "../../store/app";
import { LOG_LINES, projectNames, redactConfig, redactNamed, type ReviewedKind } from "../../support/supportAttachments";
import type { SupportAttachment } from "../../support/supportChatStore";
import { messageOf } from "../../undoTurn/undoTurn";
import { lineCount } from "../composerChips";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { FIELD_CLASS } from "../ui/fields";
import { Modal } from "../ui/Modal";

const WORDS: Record<
  ReviewedKind,
  {
    title: string;
    note: string;
    empty: string;
    file: string;
    name: string;
    chip: (lines: string) => string;
    attach: (lines: string) => string;
  }
> = {
  log: {
    title: "Lines from lpm's log",
    note: "Project and home folder names, passwords and tokens are already taken out. Delete any line you'd rather not share.",
    empty: "lpm hasn't written anything to its log yet.",
    file: "lpm-log.txt",
    name: "lpm log",
    chip: (lines) => `${lines}, reviewed`,
    attach: (lines) => `Attach ${lines}`,
  },
  config: {
    title: "A project's lpm config",
    note: "The project's names, paths, passwords and tokens are already taken out. Delete anything else you'd rather not share.",
    empty: "This project has no lpm config.",
    file: "lpm-config.yml",
    name: "lpm config",
    chip: () => "names and paths removed",
    attach: () => "Attach config",
  },
};

// The text the user reviews, with project names, home folder names and
// credentials taken out. A picked project's config loses only its own names, so
// another project called "web" doesn't blank out a service.
async function load(kind: ReviewedKind, project: string, file?: string): Promise<string> {
  const projects = useAppStore.getState().projects;
  if (kind === "log") {
    const log: string = await (file ? ReadLogFile(file, LOG_LINES) : ReadAppLog(LOG_LINES));
    return redactNamed(log, projectNames(projects));
  }
  if (file) return redactConfig(await ReadFile(file), projects);
  const info = projects.find((p) => p.name === project);
  return info ? redactConfig(await ReadConfig(info.name), [info]) : "";
}

// Text the user sees, and trims, before it's attached: the last lines of lpm's
// own log, or one project's config with its names and paths taken out. A
// dropped `file` is read the same way in their place.
export function SupportAttachReview({
  kind,
  file,
  onAttach,
  onClose,
}: {
  kind: ReviewedKind;
  file?: string;
  onAttach: (attachment: SupportAttachment) => void;
  onClose: () => void;
}) {
  const names = useAppStore(useShallow((s) => s.projects.map((p) => p.name)));
  const shownNames = useAppStore(useShallow((s) => s.projects.map((p) => displayNameForProjectName(p.name, s.projects))));
  const [project, setProject] = useState(() => useAppStore.getState().selected ?? names[0] ?? "");
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dropped = file ? basename(file) : "";
  // lpm names a project's config after it, so a dropped one is saved under another name.
  const savedAs = kind === "config" ? WORDS.config.file : dropped;
  const words = file
    ? { ...WORDS[kind], title: dropped, file: savedAs, name: dropped, note: WORDS.log.note, empty: "This file is empty." }
    : WORDS[kind];
  const lines = lineCount((text ?? "").trim());
  const counted = plural(lines, "line");

  useEffect(() => {
    let gone = false;
    setText(null);
    setError("");
    load(kind, project, file).then(
      (loaded) => !gone && setText(loaded),
      (err) => {
        if (gone) return;
        setText("");
        setError(messageOf(err));
      },
    );
    return () => {
      gone = true;
    };
  }, [kind, project, file]);

  const attach = async () => {
    if (!text?.trim()) return;
    setSaving(true);
    try {
      const path: string = await SaveSupportAttachment(words.file, text.trim() + "\n");
      onAttach({ id: crypto.randomUUID(), kind, label: `${words.name} · ${words.chip(counted)}`, path });
      onClose();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      backdropClassName="bg-black/40"
      contentClassName="w-[min(640px,calc(100vw-48px))] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="flex flex-col gap-3 p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{words.title}</h2>
          <p className="text-xs text-[var(--text-muted)]">{words.note}</p>
        </div>
        {kind === "config" && !file && (
          <AnchoredSelect
            value={project}
            options={names}
            onChange={setProject}
            label={(name) => shownNames[names.indexOf(name)] ?? name}
            ariaLabel="Project"
            triggerClassName="w-full"
          />
        )}
        <textarea
          aria-label={words.title}
          value={text ?? ""}
          onChange={(e) => setText(e.target.value)}
          placeholder={text === null ? "Loading…" : words.empty}
          spellCheck={false}
          className={`${FIELD_CLASS} h-[320px] resize-none p-3 font-mono text-[11.5px]! leading-[1.5]`}
        />
        {error && <p className="text-xs text-[var(--accent-red-text)]">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-muted)]">{counted}</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              Cancel
            </button>
            <button type="button" disabled={!lines || saving} onClick={() => void attach()} className={BTN_PRIMARY}>
              {words.attach(counted)}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
