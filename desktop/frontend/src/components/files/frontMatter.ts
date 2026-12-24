const FRONT_MATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const YAML_KEY = /^\s*(?:#.*\r?\n\s*)*[\w"'][^\r\n]*?:(?:\s|$)/;

/** A document's front matter as a YAML block. Read as Markdown, the rule under
 *  it turns its last lines into a heading. */
export function showFrontMatter(text: string): string {
  const found = FRONT_MATTER.exec(text);
  if (!found || !YAML_KEY.test(found[1])) return text;
  return `~~~~~yaml\n${found[1]}\n~~~~~\n\n${text.slice(found[0].length)}`;
}
