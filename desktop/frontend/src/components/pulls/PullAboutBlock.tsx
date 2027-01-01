import type { PullAbout } from "../../pulls";
import { relativeAgo } from "../../relativeTime";
import { PullDescription } from "./PullDescription";

// What a pull request is for, above the files it changes.
export function PullAboutBlock({ about }: { about: PullAbout }) {
  const { author, createdAt, head, base, body } = about;
  return (
    <section aria-label="About this pull request" className="select-text border-b border-[var(--border)] px-4 py-3.5">
      <p className="text-[12px] text-[var(--text-muted)]">
        <span className="font-medium text-[var(--text-secondary)]">{author}</span> opened this {relativeAgo(createdAt)}
        {" · "}
        <span className="break-words font-mono text-[11px]">
          {head} → {base}
        </span>
      </p>
      {body && (
        <div className="mt-1.5">
          <PullDescription text={body} />
        </div>
      )}
    </section>
  );
}
