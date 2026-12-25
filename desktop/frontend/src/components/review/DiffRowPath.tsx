/** A diff header's path: short of room, its folder is cut and the file name stays. */
export function DiffRowPath({ path }: { path: string }) {
  const cut = path.lastIndexOf("/");
  const folder = path.slice(0, Math.max(0, cut));
  const name = path.slice(cut + 1);
  return (
    <span title={path} className="flex min-w-0 whitespace-nowrap text-[11px] font-medium">
      {folder && <span className="min-w-0 shrink-[9999] truncate text-[var(--text-muted)]">{folder}</span>}
      <span className="min-w-0 truncate text-[var(--text-primary)]">{folder ? `/${name}` : name}</span>
    </span>
  );
}
