type Column<Key extends string> = { key: Key; label: string };

type Row<Key extends string> = { name: string } & Record<Key, string>;

type Props<Key extends string> = {
  columns: Column<Key>[];
  rows: Row<Key>[];
  // The app the others are read against, when the list has one.
  referenceName?: string;
};

export function GlanceTable<Key extends string>({
  columns,
  rows,
  referenceName,
}: Props<Key>) {
  const rowTone = (row: Row<Key>) =>
    row.name === referenceName
      ? "bg-gray-50/80 dark:bg-white/[0.025]"
      : row.name === "lpm"
        ? "bg-gray-100/70 dark:bg-white/[0.04]"
        : "";

  return (
    <>
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-800">
              <th
                scope="col"
                className="px-5 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
              >
                App
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className="px-4 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
            {rows.map((row) => (
              <tr key={row.name} className={rowTone(row)}>
                <th
                  scope="row"
                  className="px-5 py-3.5 text-left align-top font-semibold text-gray-900 dark:text-white"
                >
                  {row.name}
                  {row.name === referenceName && (
                    <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                      for reference
                    </span>
                  )}
                </th>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className="px-4 py-3.5 align-top leading-snug text-gray-600 dark:text-gray-400"
                  >
                    {row[column.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={row.name}
            className={`rounded-2xl border border-gray-200 p-4 dark:border-gray-800 ${rowTone(row)}`}
          >
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {row.name}
              {row.name === referenceName && (
                <span className="font-normal text-gray-500 dark:text-gray-400">
                  {" "}
                  · for reference
                </span>
              )}
            </h3>
            <dl className="mt-2 space-y-1.5 text-sm">
              {columns.map((column) => (
                <div key={column.key} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                    {column.label}
                  </dt>
                  <dd className="text-right text-gray-700 dark:text-gray-300">
                    {row[column.key]}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
