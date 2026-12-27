interface FilesNameGoesToProps {
  dir: string;
  newFolders: number;
  creating: boolean;
}

// What Enter will do with a path typed as a name.
export function FilesNameGoesTo({ dir, newFolders, creating }: FilesNameGoesToProps) {
  return (
    <>
      {creating ? "Goes in" : "Moves to"}{" "}
      {dir ? <span className="text-[var(--text-primary)]">{dir}</span> : "the top of the project"}
      {newFolders > 0 && (newFolders === 1 ? ", a new folder" : `, ${newFolders} new folders`)}
    </>
  );
}
