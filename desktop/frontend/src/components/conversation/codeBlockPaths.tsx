import { isProseLang } from "../codeBlockInfo";
import { isShellLang, type CodePath } from "../codeRun";
import { pathPieces } from "./answerPaths";
import { ConversationPathLink } from "./ConversationPathLink";

// A bare file name is read only in a block of words or commands, where code's
// `obj.method` can't pass for one.
const readsNames = (lang: string) => isProseLang(lang) || isShellLang(lang);

// The files a line of a code block in an answer names, opening as they would
// from the terminal and, as there, only marked under the pointer.
export function codeBlockPaths(line: string, lang: string): CodePath[] {
  const names = readsNames(lang);
  return pathPieces(line)
    .filter(({ path }) => names || !path.bare)
    .map(({ start, end, path }) => ({
      start,
      end,
      link: (words) => (
        <ConversationPathLink path={path} quiet>
          {words}
        </ConversationPathLink>
      ),
    }));
}
