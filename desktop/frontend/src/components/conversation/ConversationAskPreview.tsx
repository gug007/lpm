// The preview Claude draws beside a question's options, the highlighted one's,
// as it draws it.
export function ConversationAskPreview({ rows }: { rows: string[] }) {
  return (
    <pre
      aria-label="Preview"
      className="max-h-60 min-w-0 max-w-full select-text overflow-auto rounded-[10px] bg-[color-mix(in_srgb,var(--text-primary)_3%,transparent)] px-3 py-2.5 font-mono text-[12px] leading-[1.45] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)]"
    >
      {rows.join("\n")}
    </pre>
  );
}
