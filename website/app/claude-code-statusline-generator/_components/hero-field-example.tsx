import { Braces, ChevronDown } from "lucide-react";
import { EXAMPLE_JSON } from "./hero-field-data";
import { tokenize, type Token } from "./output-highlight";

const ON_DARK: Partial<Record<NonNullable<Token["tone"]>, string>> = {
  key: "text-sky-300",
  string: "text-emerald-300",
  number: "text-amber-300",
  keyword: "text-fuchsia-300",
};

const TOKENS = tokenize(EXAMPLE_JSON, "json");

export function FieldExample() {
  return (
    <details className="group border-t border-gray-200 dark:border-gray-800">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-950 motion-reduce:transition-none dark:text-gray-300 dark:hover:bg-white/[0.03] dark:hover:text-white [&::-webkit-details-marker]:hidden">
        <Braces className="h-4 w-4 text-gray-500 dark:text-gray-400" aria-hidden />
        See an example of the JSON
        <ChevronDown
          className="ml-auto h-4 w-4 text-gray-500 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none dark:text-gray-400"
          aria-hidden
        />
      </summary>
      <div className="px-5 pb-5">
        <pre
          data-on-dark
          tabIndex={0}
          className="overflow-x-auto rounded-xl border border-white/10 bg-[#080808] p-4 font-mono text-[12px] leading-relaxed text-zinc-500"
        >
          <code>
            {TOKENS.map((token, index) => {
              const className = token.tone && ON_DARK[token.tone];
              return className ? (
                <span key={index} className={className}>
                  {token.text}
                </span>
              ) : (
                token.text
              );
            })}
          </code>
        </pre>
        <p className="mt-2.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          Trimmed to the fields above, with the sample values this page uses.
          The real object has more, and some fields only appear when they apply.
        </p>
      </div>
    </details>
  );
}
