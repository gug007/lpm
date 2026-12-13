export function PreviewNote({ note, hidden }: { note: string; hidden: string[] }) {
  return (
    <p className="min-h-10 px-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
      {note}
      {hidden.length > 0 && (
        <>
          {" "}
          Hidden until they have a value:{" "}
          <span className="font-medium text-gray-700 dark:text-gray-300">{hidden.join(", ")}</span>.
        </>
      )}
    </p>
  );
}
