// A copy's name ends in what tells it apart, a ticket or a number, so a long
// one is cut in its middle and keeps its end. One named in words, as a copy made
// for a task is, says the most at its start.
const KEEP = 10;
const LONG = 24;
const inWords = (text: string) => text.includes(" ") && !/\d/.test(text.slice(-KEEP));

/** A card's title, cut where it says least. */
export function BoardCardTitleText({ text, keepEnd }: { text: string; keepEnd: boolean }) {
  if (!keepEnd || text.length <= LONG || inWords(text)) return <>{text}</>;
  return (
    <span className="flex min-w-0">
      <span className="min-w-0 truncate">{text.slice(0, -KEEP)}</span>
      <span className="shrink-0">{text.slice(-KEEP)}</span>
    </span>
  );
}
