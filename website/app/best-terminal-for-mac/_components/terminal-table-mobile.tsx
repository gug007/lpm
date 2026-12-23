import { TERMINALS, type MacTerminal } from "./terminals-data";

type Props = {
  columns: { key: keyof MacTerminal; label: string }[];
};

export function TerminalTableMobile({ columns }: Props) {
  return (
    <ul className="space-y-4 md:hidden">
      {TERMINALS.map((terminal) => (
        <li
          key={terminal.name}
          className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800"
        >
          <p className="font-semibold text-gray-900 dark:text-white">
            {terminal.name}
          </p>
          <dl className="mt-3 space-y-2 text-sm leading-relaxed">
            {columns.map(({ key, label }) => (
              <div key={key} className="grid grid-cols-[7.5rem_1fr] gap-3">
                <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
                <dd className="text-gray-700 dark:text-gray-300">
                  {terminal[key]}
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
