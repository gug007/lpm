import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { count } from "../../count";
import { errorText } from "../../errorText";
import { diffTexts } from "../../lineDiff";
import type { SkillChanges } from "../../lpmCommands";
import { ConversationDiff } from "../conversation/ConversationDiff";
import { LineCounts } from "../LineCounts";
import { useSkillUpdatesView } from "./skillUpdatesContext";

const MUTED = "text-[11.5px] text-[var(--text-muted)]";

function siteOf(url: string): string {
  const host = new URL(url).hostname;
  if (host.includes("github")) return "Open on GitHub";
  return host.includes("gitlab") ? "Open on GitLab" : "Open repository";
}

/** What Update would change in a skill: the lines of its SKILL.md, and the names of
 *  its other files that differ. Reading it changes nothing. */
export function SkillChangesPanel({ name }: { name: string }) {
  const { changesOf } = useSkillUpdatesView();
  const [changes, setChanges] = useState<SkillChanges | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    changesOf(name).then(
      (read) => !gone && setChanges(read),
      (err) => !gone && setFailed(errorText(err)),
    );
    return () => {
      gone = true;
    };
  }, [name, changesOf]);

  const rows = useMemo(() => {
    const all = changes?.latest == null ? [] : diffTexts(changes.installed, changes.latest);
    return all.some((r) => r.kind === "code" && r.type !== "ctx") ? all : [];
  }, [changes]);
  const linesOf = (type: "add" | "del") => rows.filter((r) => r.kind === "code" && r.type === type).length;

  const problem = failed ?? changes?.problem;
  const others = changes?.others ?? [];
  const more = others.length > 0 ? `${count(others.length, "more file", "more files")}: ${others.join(", ")}` : null;

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
      <div className={`flex min-w-0 items-center gap-2 px-3 py-[7px] ${MUTED}`}>
        <span className="shrink-0 font-mono text-[var(--text-primary)]">SKILL.md</span>
        <LineCounts added={linesOf("add")} removed={linesOf("del")} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate" title={others.length > 0 ? others.join("\n") : undefined}>
          {more}
        </span>
        {changes?.url && (
          <button
            type="button"
            onClick={() => changes.url && BrowserOpenURL(changes.url)}
            className="flex shrink-0 items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {siteOf(changes.url)}
            <ExternalLink size={11} aria-hidden />
          </button>
        )}
      </div>
      {problem && <p className={`border-t border-[var(--border)] px-3 py-2 ${MUTED}`}>{problem}</p>}
      {rows.length > 0 ? (
        <div className="max-h-[360px] overflow-y-auto border-t border-[var(--border)]">
          <ConversationDiff rows={rows} />
        </div>
      ) : (
        !problem && (
          <p role="status" className={`border-t border-[var(--border)] px-3 py-2 ${MUTED}`}>
            {changes ? "Its instructions stay the same." : "Reading the new version…"}
          </p>
        )
      )}
    </div>
  );
}
