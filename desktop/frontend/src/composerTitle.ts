const IMAGE_TOKEN = / ?\[Image #\d+\]/g;

export const TITLE_NOTE =
  "\n\nThe text's first line is its title. Keep that line first, exactly as written, and apply the instruction to what follows it.";

const plain = (line: string) => line.replace(/^[#>*_\s]+|[*_\s.:]+$/g, "").toLowerCase();

// A rewrite with the original's first line, its title, back as it was written:
// the model is asked to keep it (TITLE_NOTE), and this holds whatever it answers.
export function keepTitle(original: string, rewrite: string): string {
  const title = original.trim().split("\n", 1)[0].trim();
  const text = rewrite.trim();
  if (!title || !text) return text;
  const first = text.split("\n", 1)[0];
  const bare = plain(title);
  if (first.trim() === title || (bare && plain(first) === bare)) return title + text.slice(first.length);
  const body = text.replace(IMAGE_TOKEN, (token) => (title.includes(token.trim()) ? "" : token)).trim();
  return body ? `${title}\n${body}` : title;
}
