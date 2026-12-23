/** What stands where the Last turn and Branch scopes have no files to list. */
export function FilesScopeNote({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center px-8 text-center text-[13px] text-[var(--text-muted)]">
      {text}
    </div>
  );
}
