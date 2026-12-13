import { FileText, Folder, FolderGit2 } from "lucide-react";

type Row = { name: string; depth: number; folder: boolean; key: string };

function rows(paths: string[]): Row[] {
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const path of [...paths].sort(byTree)) {
    const parts = path.split("/");
    parts.forEach((name, depth) => {
      const key = parts.slice(0, depth + 1).join("/");
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ name, depth, folder: depth < parts.length - 1, key });
    });
  }
  return out;
}

// Folders before files at every level, as an editor lists them.
function byTree(a: string, b: string): number {
  const pa = a.split("/");
  const pb = b.split("/");
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    if (pa[i] === pb[i]) continue;
    const aFolder = i < pa.length - 1;
    const bFolder = i < pb.length - 1;
    if (aFolder !== bFolder) return aFolder ? -1 : 1;
    return pa[i].localeCompare(pb[i]);
  }
  return pa.length - pb.length;
}

export function RepoTree({ project, files }: { project: string; files: string[] }) {
  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900/80">
        <FolderGit2 className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400" aria-hidden />
        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
          ~/Projects/{project}
        </span>
      </div>
      <ul className="py-3 font-mono text-xs leading-relaxed text-gray-700 dark:text-gray-300">
        {rows(files).map((row) => (
          <li
            key={row.key}
            className="flex items-center gap-1.5 px-4"
            style={{ paddingLeft: `${1 + row.depth * 1.1}rem` }}
          >
            {row.folder ? (
              <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden />
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden />
            )}
            <span className="truncate">
              {row.name}
              {row.folder ? "/" : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
