import { glanceTone, type GlanceTableProps } from "./glance";
import { GlancePhone } from "./glance-phone";
import { STICKY_FROM_LG, TABLE_ROW } from "./table-styles";

const HEADER = `border-b border-gray-200 bg-background py-4 text-left font-medium text-gray-500 dark:border-gray-800 dark:text-gray-400 ${STICKY_FROM_LG}`;

export function GlanceTable<Key extends string>({
  columns,
  rows,
  referenceName,
}: GlanceTableProps<Key>) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 md:block lg:overflow-clip dark:border-gray-800">
        <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className={`px-5 ${HEADER}`}
              >
                App
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`px-4 ${HEADER}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className={`${TABLE_ROW} ${glanceTone(row.name, referenceName)}`}>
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

      <GlancePhone columns={columns} rows={rows} referenceName={referenceName} />
    </>
  );
}
