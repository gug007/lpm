import type { InviteNote } from "../../peer/useHostInvite";

export function InviteNoteLine({ note }: { note: InviteNote }) {
  return (
    <p
      role={note.failed ? "alert" : "status"}
      className={`mt-2 px-1 text-[11px] leading-relaxed ${
        note.failed ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"
      }`}
    >
      {note.text}
    </p>
  );
}
