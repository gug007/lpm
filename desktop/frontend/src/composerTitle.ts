const IMAGE_TOKEN = / ?\[Image #\d+\]/g;
const MAX_TITLE = 80;

const KEEP_NOTE =
  "\n\nThe text is a to-do: its first line is the title and the rest is the description. Keep the title first, exactly as written, and apply the instruction to the description. If there is no description, write one by applying the instruction to the title, unless that would only repeat the title.";
const WRITE_NOTE =
  "\n\nThe text is a to-do, and its first line is too long for a title. Put a short title of your own, in plain text, on the first line, then the result of the instruction under it, keeping every detail of the original.";

const plain = (line: string) => line.replace(/^[#>*_\s]+|[*_\s.:]+$/g, "").toLowerCase();

const firstLine = (text: string) => text.trim().split("\n", 1)[0].trim();

// A first line this long is the request itself, not a name someone gave it.
const tooLong = (title: string) => title.replace(IMAGE_TOKEN, "").length > MAX_TITLE;

// What an AI action is told about a titled text, after its own instruction.
export const titleNote = (text: string) => (tooLong(firstLine(text)) ? WRITE_NOTE : KEEP_NOTE);

// A rewrite with the original's first line, its title, back as it was written:
// the model is asked to keep it (titleNote), and this holds whatever it answers.
// A first line too long for a title gives way to the one the model wrote.
export function keepTitle(original: string, rewrite: string): string {
  const title = firstLine(original);
  const text = rewrite.trim();
  if (!title || !text || tooLong(title)) return text;
  const first = text.split("\n", 1)[0];
  const bare = plain(title);
  if (first.trim() === title || (bare && plain(first) === bare)) return title + text.slice(first.length);
  const body = text.replace(IMAGE_TOKEN, (token) => (title.includes(token.trim()) ? "" : token)).trim();
  return body ? `${title}\n${body}` : title;
}
