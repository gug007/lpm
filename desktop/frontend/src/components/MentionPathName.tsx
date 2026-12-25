// A path row's name in the "@" menu: the file or folder itself first, then where
// it lives, dimmed and cut at its start, so deep rows stay easy to tell apart.
export function MentionPathName({ path }: { path: string }) {
  const [, folder = "", name] = /^(?:(.*)[\\/])?([^\\/]+[\\/]?)$/.exec(path) ?? [path, "", path];
  return (
    <span title={path} className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="max-w-[75%] shrink-0 truncate font-mono text-[13px] text-[var(--text-primary)]">{name}</span>
      {folder && (
        <span dir="rtl" className="min-w-0 flex-1 truncate text-left text-[12px] text-[var(--text-muted)]">
          <bdi>{folder}</bdi>
        </span>
      )}
    </span>
  );
}
