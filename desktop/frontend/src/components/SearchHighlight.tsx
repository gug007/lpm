import { highlightParts } from "../settingsSearchHits";
import { MatchMark } from "./MatchMark";

export function SearchHighlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.match ? <MatchMark key={i}>{part.text}</MatchMark> : part.text,
      )}
    </>
  );
}
