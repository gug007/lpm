import { useEffect, useState, type FormEvent } from "react";
import { hasPrimaryMod } from "../keyEvents";
import { enterHint } from "../shortcutHints";
import { useAppStore } from "../store/app";
import { closeAboutEditor, useAboutEditor } from "../store/aboutEditor";
import { AboutField } from "./AboutField";
import { projectDisplayName } from "./ProjectNameDisplay";
import { Modal } from "./ui/Modal";

const SAVE_KEYS = enterHint({ meta: true }, "↩");

// Edits the About of the project the editor was opened for, from its menu or
// its links' card.
export function AboutEditModal() {
  const name = useAboutEditor((s) => s.project);
  const project = useAppStore((s) => (name ? s.projects.find((p) => p.name === name) : undefined));
  const parent = useAppStore((s) =>
    project?.parentName ? s.projects.find((p) => p.name === project.parentName) : undefined,
  );
  const setProjectAbout = useAppStore((s) => s.setProjectAbout);
  const initial = project?.about ?? "";
  const [value, setValue] = useState(initial);

  useEffect(() => {
    if (name) setValue(initial);
    // Only on opening: a refresh while it's open mustn't wipe what's typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const open = name !== null && project !== undefined;
  const changed = value.trim() !== initial.trim();

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    if (!name) return;
    void setProjectAbout(name, value);
    closeAboutEditor();
  };

  return (
    <Modal
      open={open}
      onClose={closeAboutEditor}
      zIndexClassName="z-[60]"
      contentClassName="w-[460px] rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-2xl"
    >
      <form onSubmit={save} noValidate>
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">About</h3>
        <p className="mt-1 truncate text-[13px] font-medium text-[var(--text-primary)]">
          {project ? projectDisplayName(project, parent) : ""}
        </p>
        <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
          What it's for. Links in it show as icons beside its name in the sidebar.
        </p>
        <div className="mt-3">
          <AboutField
            value={value}
            onChange={setValue}
            ariaLabel="About"
            maxLines={12}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter" && hasPrimaryMod(e)) save(e);
            }}
          />
        </div>
        <div className="mt-5 flex items-center justify-end gap-1">
          <span className="mr-auto text-[11px] text-[var(--text-muted)]">{SAVE_KEYS} to save</span>
          <button
            type="button"
            onClick={closeAboutEditor}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!changed}
            className="rounded-lg bg-[var(--text-primary)] px-4 py-1.5 text-sm font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-30"
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
