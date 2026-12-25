export interface CloneInput {
  url: string;
  // From a command's -b / --branch, or "".
  branch: string;
}

const COMMAND = /^(?:\$\s+)?git\s+clone\s+/i;
const REMOTE = /^(?:[a-z][a-z0-9+.-]*:\/\/|[^\s@/]+@[^\s:/]+:)/i;
// github.com/acme/storefront: a host with a dot, then a path.
const PLAIN_ADDRESS = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?\/[^\s/]/i;

const unquoted = (word: string) => word.replace(/^(["'])(.*)\1$/, "$2");

const withScheme = (address: string) => (PLAIN_ADDRESS.test(address) ? `https://${address}` : address);

function branchOf(words: string[]): string {
  for (const [i, word] of words.entries()) {
    if (word === "-b" || word === "--branch") return words[i + 1] ?? "";
    const joined = /^--branch=(.+)$/.exec(word);
    if (joined) return joined[1];
  }
  return "";
}

// What to clone, from what people have at hand: an address with or without
// https://, or the whole `git clone …` line a README gives. Text that is
// neither comes back as it was, trimmed.
export function cloneInput(text: string): CloneInput {
  const raw = text.trim();
  const command = COMMAND.exec(raw);
  if (!command) return { url: withScheme(unquoted(raw)), branch: "" };
  const [line] = raw.slice(command[0].length).split(/[\r\n;&|]/);
  const words = line.trim().split(/\s+/).map(unquoted);
  const address = words.find((w) => REMOTE.test(w) || PLAIN_ADDRESS.test(w));
  if (!address) return { url: raw, branch: "" };
  return { url: withScheme(address), branch: branchOf(words) };
}
