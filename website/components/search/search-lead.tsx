export type SearchLeadText = { text: string; strong?: string };

export const spokenLead = ({ text, strong }: SearchLeadText): string =>
  strong ? `${text} ${strong}.` : text;

// One line over the results, when they aren't quite what was typed.
export function SearchLead({ text, strong }: SearchLeadText) {
  return (
    <p className="px-5 pt-3 pb-1 text-[13px] leading-snug text-gray-500 dark:text-gray-400">
      {text}
      {strong && (
        <>
          {" "}
          <strong className="font-semibold text-gray-900 dark:text-gray-100">{strong}</strong>.
        </>
      )}
    </p>
  );
}
