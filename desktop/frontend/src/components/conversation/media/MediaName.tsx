// The end of a name kept whole: the extension and what tells one draft from the next.
const ENDING = 9;

// A file's name on one line, cut in its middle where there's no room for it all.
export function MediaName({ name }: { name: string }) {
  const chars = [...name];
  return (
    <span className="flex min-w-0" title={name}>
      <span className="truncate whitespace-pre">{chars.slice(0, -ENDING).join("")}</span>
      <span className="shrink-0 whitespace-pre">{chars.slice(-ENDING).join("")}</span>
    </span>
  );
}
