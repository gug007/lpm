import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { CheckFailedLog } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import { isFailureLine } from "../checkLog";
import type { CheckFailedLog as FailedLog, PrCheck } from "../types";

// Mixed toward the terminal's own text, so it reads on a light or dark terminal theme.
const FAILURE_TEXT = "text-[color-mix(in_srgb,var(--accent-red)_70%,var(--terminal-fg))]";

type Reading = { kind: "loading" } | { kind: "error"; message: string } | { kind: "loaded"; log: FailedLog };

/** A failed check opened in the checks menu: the step that failed and the last
 *  lines it printed, read on this computer (or the one the project is on), as
 *  the phone's CI sheet shows them. */
export function CheckLogPanel({
  projectPath,
  check,
  onOpenFull,
}: {
  projectPath: string;
  check: PrCheck;
  onOpenFull: () => void;
}) {
  const [reading, setReading] = useState<Reading>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const scroller = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let current = true;
    setReading({ kind: "loading" });
    CheckFailedLog(projectPath, check.url)
      .then((log) => current && setReading({ kind: "loaded", log }))
      .catch((err: unknown) => current && setReading({ kind: "error", message: String(err) }));
    return () => {
      current = false;
    };
  }, [projectPath, check.url, attempt]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [reading]);

  const openFull = () => {
    onOpenFull();
    BrowserOpenURL(check.url);
  };

  return (
    <div className="mx-2 mb-1.5 mt-0.5 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] text-[11px]">
      {reading.kind === "loading" && (
        <div className="flex items-center gap-2 px-2.5 py-2 text-[var(--text-muted)]">
          <LoaderCircle size={12} className="animate-spin" />
          Reading the log…
        </div>
      )}
      {reading.kind === "error" && (
        <div className="px-2.5 py-2">
          <p className="leading-snug text-[var(--text-secondary)]">{reading.message}</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="mt-1 text-[var(--accent-blue)] hover:underline"
          >
            Try again
          </button>
        </div>
      )}
      {reading.kind === "loaded" && (
        <>
          <div className="flex items-center gap-2 px-2.5 pb-1 pt-1.5 text-[var(--text-muted)]">
            <span className="min-w-0 truncate font-medium text-[var(--text-secondary)]" title={reading.log.step}>
              {reading.log.step}
            </span>
            <span className="ml-auto shrink-0">
              {reading.log.more ? `last ${reading.log.lines.length} lines` : "failed"}
            </span>
          </div>
          <pre
            ref={scroller}
            aria-label={`Log of ${reading.log.step}`}
            className="max-h-56 select-text overflow-auto bg-[var(--terminal-bg)] px-2.5 py-1.5 font-mono text-[10.5px] leading-[1.45] text-[color-mix(in_srgb,var(--terminal-fg)_85%,var(--terminal-bg))]"
          >
            {reading.log.lines.map((line, i) => (
              <div key={i} className={isFailureLine(line) ? FAILURE_TEXT : undefined}>
                {line || " "}
              </div>
            ))}
          </pre>
        </>
      )}
      <button
        type="button"
        onClick={openFull}
        className="flex w-full items-center gap-1.5 rounded-b-md px-2.5 py-1.5 text-left text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <ExternalLink size={11} />
        Show the full log
      </button>
    </div>
  );
}
