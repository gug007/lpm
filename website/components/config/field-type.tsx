export type FieldValue = {
  value: string;
  isDefault?: boolean;
  // Says what goes there, rather than being the word to type.
  described?: boolean;
};

// What a field takes: its type, or, when only a few words will do, those words
// with the default marked.
export function FieldType({ type, values }: { type: string; values?: FieldValue[] }) {
  if (!values) return <code className="font-mono">{type}</code>;
  return (
    <ul className="max-md:flex max-md:flex-wrap max-md:gap-x-3 md:space-y-0.5">
      {values.map(({ value, isDefault, described }) => (
        <li key={value} className="leading-[18px]">
          <span
            className={
              described ? "text-[11px]" : "font-mono text-[11px] text-gray-800 dark:text-gray-200"
            }
          >
            {value}
          </span>
          {isDefault && <span> default</span>}
        </li>
      ))}
    </ul>
  );
}
