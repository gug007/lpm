import type { HistoryCommit } from "./gitHistory";

// As short as Git takes a hash.
const HASH = /^[0-9a-f]{4,40}$/;

type Searched = Pick<HistoryCommit, "hash" | "subject" | "body" | "author" | "email">;

/** Whether a loaded commit is one `query` looks for, as git_history_search
 *  decides it for the rest: every word in the message, or the whole query in the
 *  author or at the start of the hash. */
export function commitMatches(commit: Searched, query: string): boolean {
  const typed = query.trim().toLowerCase();
  if (!typed) return true;
  if (HASH.test(typed) && commit.hash.startsWith(typed)) return true;
  if (`${commit.author} <${commit.email}>`.toLowerCase().includes(typed)) return true;
  const message = `${commit.subject}\n${commit.body}`.toLowerCase();
  return typed.split(/\s+/).every((word) => message.includes(word));
}

/** The loaded commits that match, in the order of the history, then the older
 *  ones Git found. Git also knows which commits changed a file of that name. */
export function searchResults(
  loaded: HistoryCommit[],
  query: string,
  found: HistoryCommit[],
): HistoryCommit[] {
  const hashes = new Set(found.map((c) => c.hash));
  const known = new Set(loaded.map((c) => c.hash));
  return [
    ...loaded.filter((c) => hashes.has(c.hash) || commitMatches(c, query)),
    ...found.filter((c) => !known.has(c.hash)),
  ];
}
