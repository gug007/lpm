import type { ReactNode } from "react";

interface AccountDetailProps {
  signedIn: boolean;
  email?: string;
  // How many projects always use it, with a way to change which.
  projects?: ReactNode;
  // The earlier account it shares a login with, by name.
  sameAsName?: string;
}

/** Under an account's name in Settings → Accounts & usage: its email, and the
 *  projects that use it. */
export function AccountDetail({ signedIn, email, projects, sameAsName }: AccountDetailProps) {
  if (!signedIn) return "Not signed in";
  return (
    <>
      {email || "Signed in"}
      {projects && (
        <>
          {" · "}
          {projects}
        </>
      )}
      {sameAsName && <span className="text-[var(--accent-amber-text)]"> · same login as {sameAsName}</span>}
    </>
  );
}
