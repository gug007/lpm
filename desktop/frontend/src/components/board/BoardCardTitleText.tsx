// A copy's name ends in what tells it apart, a ticket or a number, so a long
// one is cut in its middle and keeps its end.
const KEEP = 10;
const LONG = 24;

/** A card's title, cut where it says least. */
export function BoardCardTitleText({ text, keepEnd }: { text: string; keepEnd: boolean }) {
  if (!keepEnd || text.length <= LONG) return <>{text}</>;
  return (
    <span className="flex min-w-0">
      <span className="min-w-0 truncate">{text.slice(0, -KEEP)}</span>
      <span className="shrink-0">{text.slice(-KEEP)}</span>
    </span>
  );
}
