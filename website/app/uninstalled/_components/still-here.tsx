import Link from "next/link";
import { Folder } from "lucide-react";
import { LINK } from "@/components/prose";
import { SECURITY_PATH } from "@/lib/links";

// The Windows uninstaller leaves the user's own data where it is.
export function StillHere({ className = "" }: { className?: string }) {
  return (
    <section
      className={`flex gap-3 rounded-xl border border-gray-200 p-4 text-left dark:border-gray-800 ${className}`}
    >
      <Folder className="mt-0.5 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden />
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Still on this computer
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          The{" "}
          <code className="font-mono text-[13px] text-gray-800 dark:text-gray-200">.lpm</code>{" "}
          folder in your user folder keeps your settings, project config and saved logins in case
          you come back. Delete it to remove them too.{" "}
          <Link href={`${SECURITY_PATH}#on-your-computer`} className={LINK}>
            What lpm adds
          </Link>
        </p>
      </div>
    </section>
  );
}
