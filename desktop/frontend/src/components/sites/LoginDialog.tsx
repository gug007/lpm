import { useState } from "react";
import type { LoginInput, SiteRow } from "../../sites";
import { Modal } from "../ui/Modal";
import { LoginForm } from "./LoginForm";

interface Target {
  /** The saved login being changed, or null for a new one. */
  editing: SiteRow | null;
  site: string;
  password: string;
  changingPassword: boolean;
}

// Adding a login by hand, or changing one this project saved.
export function LoginDialog({
  project,
  nameOf,
  editing,
  site,
  rows,
  projects,
  touchId,
  onePassword,
  shareable = true,
  onSave,
  onClose,
}: {
  project: string;
  /** A project as the sidebar names it. */
  nameOf: (project: string) => string;
  editing: SiteRow | null;
  site: string;
  /** The page's sites, which say when a new login would replace a saved one. */
  rows: SiteRow[];
  projects: string[];
  touchId: boolean;
  /** A login can be picked from 1Password. */
  onePassword: boolean;
  /** False for a paired server's project: its logins are its own, and filled
   * on a computer nobody can sign in on by hand. */
  shareable?: boolean;
  onSave: (login: LoginInput, editing: SiteRow | null) => Promise<boolean>;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<Target>({
    editing,
    site,
    password: "",
    changingPassword: false,
  });

  return (
    <Modal
      open
      onClose={onClose}
      contentClassName="flex max-h-[calc(100vh-6rem)] w-[480px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <LoginForm
        key={target.editing?.loginId ?? "new"}
        {...target}
        project={project}
        nameOf={nameOf}
        rows={rows}
        projects={projects}
        touchId={touchId}
        onePassword={onePassword}
        shareable={shareable}
        onSave={(login) => onSave(login, target.editing)}
        onChangePassword={(row, password) =>
          setTarget({
            editing: row,
            site: row.site,
            password,
            changingPassword: true,
          })
        }
        onClose={onClose}
      />
    </Modal>
  );
}
