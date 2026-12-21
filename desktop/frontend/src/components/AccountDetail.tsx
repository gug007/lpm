interface AccountDetailProps {
  signedIn: boolean;
  email?: string;
  // The projects set to use it, by name.
  projects?: string[];
  // The earlier account it shares a login with, by name.
  sameAsName?: string;
}

/** Under an account's name in Settings → Accounts & usage: its email, and how
 *  many projects use it. */
export function AccountDetail({ signedIn, email, projects = [], sameAsName }: AccountDetailProps) {
  if (!signedIn) return "Not signed in";
  return (
    <>
      {email || "Signed in"}
      {projects.length > 0 && (
        <>
          {" · "}
          <span title={`Used by ${projects.join(", ")}`}>
            {projects.length} project{projects.length === 1 ? "" : "s"}
          </span>
        </>
      )}
      {sameAsName && <span className="text-[var(--accent-amber-text)]"> · same login as {sameAsName}</span>}
    </>
  );
}
