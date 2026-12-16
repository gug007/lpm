import Link from "next/link";
import { LINUX_HOST_PATH, WORKTREE_AGENTS_PATH } from "@/lib/links";

export function ToolMatrixFootnote() {
  return (
    <div className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400 [&_code]:font-mono [&_code]:text-xs">
      <p>
        The lpm column covers the app and its <code>lpm</code> command
        together. Anything that changes what is running — starting,
        stopping, restarting — is the app&apos;s job, and the command hands
        it over, so keep lpm open for those; reading what is already
        running (<code>lpm list</code>, <code>lpm logs</code>) works
        either way.
      </p>
      <p className="mt-3">
        lpm&apos;s desktop app runs on macOS, and in beta on Windows 11
        and 64-bit x86 Linux. A headless Linux server can also take the
        other end of it — the services and the agents run there, the
        desktop app drives them —{" "}
        <Link
          href={LINUX_HOST_PATH}
          className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
        >
          see the guide
        </Link>
        .
      </p>
      <p className="mt-3">
        Duplicating a project gives each agent its own checkout, so two of
        them never save over each other&apos;s work; the database
        underneath stays shared, and so do the ports unless you give each
        copy its own. lpm checks the ports a project declares before it
        starts and names whatever process is holding one. A worktree copy
        brings your <code>.env</code>, <code>*.local</code> and key files
        along with what git tracks, and you choose which. Node packages
        come only if you ask lpm to install them —{" "}
        <Link
          href={WORKTREE_AGENTS_PATH}
          className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
        >
          here is what a worktree leaves behind
        </Link>
        .
      </p>
    </div>
  );
}
