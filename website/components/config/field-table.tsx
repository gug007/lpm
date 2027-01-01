import type { ReactNode } from "react";
import { FieldType, type FieldValue } from "./field-type";

export type Field = {
  name: string;
  type: string;
  // The words it takes, for a field that takes only those.
  values?: FieldValue[];
  required: boolean;
  description: ReactNode;
};

// Where a field's row is on its page, for links and the docs search.
export const fieldId = (name: string): string => `field-${name}`;

// One set of rows, so a link to a field works at any width: a table, laid out
// as cards on a phone.
export function FieldTable({ fields }: { fields: Field[] }) {
  const hasRequired = fields.some((f) => f.required);
  return (
    <div>
      <div className="rounded-xl border-gray-200 md:overflow-x-auto md:border dark:border-gray-800">
        <table className="w-full text-left text-xs max-md:block">
          <thead className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500 max-md:sr-only dark:bg-gray-900/60 dark:text-gray-400">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Field
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Type
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Description
              </th>
            </tr>
          </thead>
          <tbody className="align-top max-md:block max-md:space-y-2 md:divide-y md:divide-gray-100 dark:md:divide-gray-800/60">
            {fields.map((f) => (
              <tr
                key={f.name}
                id={fieldId(f.name)}
                className="border-gray-200 transition-colors target:bg-gray-100 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-baseline max-md:gap-x-3 max-md:rounded-xl max-md:border max-md:px-4 max-md:py-3 dark:border-gray-800 dark:target:bg-white/[0.06]"
              >
                <td className="whitespace-nowrap md:px-4 md:py-3">
                  <code className="font-mono text-[11px] font-semibold text-gray-900 dark:text-gray-100">
                    {f.name}
                  </code>
                  {f.required && (
                    <span aria-label="required" className="ml-0.5 text-rose-500">
                      *
                    </span>
                  )}
                </td>
                <td
                  className={`whitespace-nowrap text-[10px] text-gray-500 md:px-4 md:py-3 dark:text-gray-400 ${
                    f.values
                      ? "max-md:col-span-2 max-md:mt-1"
                      : "border-gray-200 max-md:rounded max-md:border max-md:px-1.5 max-md:py-0.5 dark:border-gray-800"
                  }`}
                >
                  <FieldType type={f.type} values={f.values} />
                </td>
                <td className="leading-relaxed text-gray-500 max-md:col-span-2 max-md:mt-2 md:px-4 md:py-3 dark:text-gray-400">
                  {f.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasRequired && (
        <p className="mt-2 text-[10px] text-gray-500 dark:text-gray-400">
          <span className="text-rose-500">*</span> required
        </p>
      )}
    </div>
  );
}
