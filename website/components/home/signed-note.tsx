import { ShieldCheck } from "lucide-react";
import type { DesktopOs } from "@/lib/downloads";

// Only the Mac builds are signed, so the other systems get no line at all.
export function SignedNote({ os, className }: { os: DesktopOs; className: string }) {
  if (os !== "macos") return null;
  return (
    <p className={`inline-flex items-center gap-1 text-[13px] ${className}`}>
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      Signed and notarized by Apple
    </p>
  );
}
