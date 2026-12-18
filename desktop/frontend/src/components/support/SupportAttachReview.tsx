import { useEffect, useState } from "react";
import { ReadAppLog, ReadConfig, SaveSupportAttachment } from "../../../bridge/commands";
import { useAppStore } from "../../store/app";
import {
  LOG_LINES,
  lineCount,
  redactNamed,
  type ReviewedKind,
} from "../../support/supportAttachments";
import type { SupportAttachment } from "../../support/supportChatStore";
import { messageOf } from "../../undoTurn/undoTurn";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { Modal } from "../ui/Modal";

const WORDS: Record<ReviewedKind, { title: string; note: string; empty: string }> = {
  log: {
    title: "Lines from lpm's log",
    note: "Project and home folder names, passwords and tokens are already taken out. Delete any line you'd rather not share.",
    empty: "lpm hasn't written anything to its log yet.",
  },
  config: {
    title: "A project's lpm config",
    note: "The project's names, paths, passwords and tokens are already taken out. Delete anything else you'd rather not share.",
    empty: "This project has no lpm config.",
  },
};

// Text the user sees, and trims, before it's attached: the last lines of lpm's
// own log, or one project's config with its names and paths taken out.
export function SupportAttachReview({
  kind,
  onAttach,
  onClose,
}: {
  kind: ReviewedKind;
  onAttach: (attachment: SupportAttachment) => void;
  onClose: () => void;
}) {
  const projects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => s.selected);
  const [project, setProject] = useState(() => selected ?? projects[0]?.name ?? "");
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const words = WORDS[kind];
  const lines = lineCount(text ?? "");

  useEffect(() => {
    let gone = false;
    setText(null);
    setError("");
    const info = projects.find((p) => p.name === project);
    const load: Promise<string> =
      kind === "log"
        ? ReadAppLog(LOG_LINES).then((log: string) =>
            redactNamed(log ?? "", projects.flatMap((p) => [p.name, p.label ?? ""])),
          )
        : info
          ? ReadConfig(info.name).then((config: string) => redactNamed(config ?? "", [info.name, info.label ?? ""]))
          : Promise.resolve("");
    load.then(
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
  }, [kind, project, projects]);

  const attach = async () => {
    if (!text?.trim()) return;
    setSaving(true);
    try {
      const path: string = await SaveSupportAttachment(kind === "log" ? "lpm-log.txt" : "lpm-config.yml", text.trim() + "\n");
      onAttach({
        id: crypto.randomUUID(),
        kind,
        label: kind === "log" ? `lpm log · ${lines} ${lines === 1 ? "line" : "lines"}, reviewed` : "lpm config · names and paths removed",
        path,
      });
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
        {kind === "config" && (
          <select
            aria-label="Project"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            className="h-8 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-cyan)]"
          >
            {projects.map((p) => (
              <option key={p.name} value={p.name}>
                {p.label || p.name}
              </option>
            ))}
          </select>
        )}
        <textarea
          aria-label={words.title}
          value={text ?? ""}
          onChange={(e) => setText(e.target.value)}
          placeholder={text === null ? "Loading…" : words.empty}
          spellCheck={false}
          className="h-[320px] w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] p-3 font-mono text-[11.5px] leading-[1.5] text-[var(--text-primary)] outline-none focus:border-[var(--accent-cyan)]"
        />
        {error && <p className="text-xs text-[var(--accent-red-text)]">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-muted)]">
            {lines} {lines === 1 ? "line" : "lines"}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              Cancel
            </button>
            <button type="button" disabled={!lines || saving} onClick={() => void attach()} className={BTN_PRIMARY}>
              {kind === "log" ? `Attach ${lines} ${lines === 1 ? "line" : "lines"}` : "Attach config"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
