import { middleTruncatePath } from "../middleTruncate";

const SHOWN = 5;
// What fits the width of a delete dialog.
const PATH_CHARS = 33;

// The first files behind a count, so junk can be told from real work.
export function UnsavedPaths({ paths }: { paths: string[] }) {
  const more = paths.length - SHOWN;
  return (
    <ul className="mt-0.5 list-none font-mono text-[11px] leading-[17px] text-[var(--text-secondary)]">
      {paths.slice(0, SHOWN).map((path) => (
        <li key={path} title={path} className="truncate">
          {middleTruncatePath(path, PATH_CHARS)}
        </li>
      ))}
      {more > 0 && <li className="font-sans">and {more.toLocaleString()} more</li>}
    </ul>
  );
}
