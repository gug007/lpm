import { MatchMark } from "../MatchMark";
import { phraseParts } from "./historyExcerpt";

export function PhraseMarks({ text, search }: { text: string; search: string }) {
  return (
    <>
      {phraseParts(text, search).map((part, i) =>
        part.match ? <MatchMark key={i}>{part.text}</MatchMark> : part.text,
      )}
    </>
  );
}
