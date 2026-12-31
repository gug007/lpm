import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { LoginVaultItems } from "../../../bridge/commands";
import { vaultLoginsFor, type VaultLogin } from "../../sites";
import { OnePasswordList } from "../env-secret/OnePasswordList";

// The website logins in 1Password, those for the site being added first.
export function VaultLoginPicker({
  project,
  site,
  onPick,
}: {
  project: string;
  site: string;
  onPick: (login: VaultLogin) => void;
}) {
  const [logins, setLogins] = useState<VaultLogin[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let gone = false;
    setError("");
    LoginVaultItems(project).then(
      (found) => !gone && setLogins(found),
      (err) => !gone && setError(String(err)),
    );
    return () => {
      gone = true;
    };
  }, [project, tries]);

  const needle = query.trim().toLowerCase();
  const rows = vaultLoginsFor(logins ?? [], site)
    .filter((login) => [login.title, login.username, login.vault, ...login.sites].join(" ").toLowerCase().includes(needle))
    .map((login) => ({
      key: `${login.vaultId}/${login.id}`,
      title: login.title,
      detail: [login.username, login.vault].filter(Boolean).join(" · "),
      icon: <KeyRound size={13} />,
      pick: () => onPick(login),
    }));

  return (
    <div className="flex min-h-0 flex-col">
      <OnePasswordList
        rows={rows}
        query={query}
        onQuery={setQuery}
        placeholder="Search 1Password"
        searchLabel="Search 1Password"
        listLabel="Logins in 1Password"
        loading={logins === null}
        error={error}
        onRetry={() => setTries((n) => n + 1)}
        empty={needle ? "No matches." : "1Password has no website logins here."}
      />
      <p className="shrink-0 border-t border-[var(--border)] px-3 py-1.5 text-[11px] leading-snug text-[var(--text-muted)]">
        lpm keeps the link, not the password, and reads it when an agent signs in.
      </p>
    </div>
  );
}
