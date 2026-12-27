import { MatchMark } from "../MatchMark";
import { searchParts } from "./historySearch";

export function SearchMarks({ text, search }: { text: string; search: string }) {
  return (
    <>
      {searchParts(text, search).map((part, i) =>
        part.match ? <MatchMark key={i}>{part.text}</MatchMark> : part.text,
      )}
    </>
  );
}
