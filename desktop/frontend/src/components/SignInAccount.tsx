import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { relativeAgo } from "../relativeTime";
import type { SignInLogin } from "../signin";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { MenuCheck } from "./ui/MenuCheck";

// Which account the agent is signed in with: a name, or a menu when the project
// keeps more than one login for the site.
export function SignInAccount({
  login,
  accounts,
  project,
  disabled,
  onPick,
}: {
  login: SignInLogin;
  accounts: SignInLogin[];
  /** The project, as the sidebar names it. */
  project: string;
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const projects = useAppStore((s) => s.projects);
  if (accounts.length < 2) {
    return <p className="truncate text-[13px] text-[var(--text-primary)]">{login.username}</p>;
  }
  const about = ({ shared, owner, lastUsed }: SignInLogin) => {
    const whose = shared
      ? `Shared by ${displayNameForProjectName(owner, projects)}`
      : `${project}’s login`;
    return lastUsed ? `${whose} · used ${relativeAgo(lastUsed)}` : whose;
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-label={`Account: ${login.username}`}
        disabled={disabled}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`-mx-1.5 flex max-w-[calc(100%+0.75rem)] items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 ${anchor ? "bg-[var(--bg-hover)]" : ""}`}
      >
        <span className="truncate">{login.username}</span>
        <ChevronDown size={12} className="shrink-0 text-[var(--text-muted)]" />
      </button>
      {anchor && (
        <ContextMenuShell anchor={anchor} minWidth={236} onClose={() => setAnchor(null)}>
          <div role="menu" aria-label="Sign in with" className="max-h-[min(18rem,45vh)] max-w-80 overflow-y-auto">
            {accounts.map((account) => (
              <ContextMenuItem
                key={account.id}
                label={account.username}
                description={about(account)}
                checked={account.id === login.id}
                trailing={<MenuCheck on={account.id === login.id} />}
                onClick={() => {
                  setAnchor(null);
                  onPick(account.id);
                }}
              />
            ))}
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
