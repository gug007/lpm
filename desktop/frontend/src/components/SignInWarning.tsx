import { TriangleAlert } from "lucide-react";

export function SignInWarning({ id, children }: { id?: string; children: string }) {
  return (
    <p
      id={id}
      role="status"
      className="flex items-start gap-1.5 text-[12px] leading-snug text-[var(--accent-amber-text)]"
    >
      <TriangleAlert size={13} className="mt-px shrink-0" />
      {children}
    </p>
  );
}
