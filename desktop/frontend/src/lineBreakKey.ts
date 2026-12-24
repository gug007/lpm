// Claude takes a "\" right before Enter as a line break, and the text stays unsent
// in its box. It drops a space after the text from what it sends.
export const shutLineBreak = (text: string) => (text.endsWith("\\") ? `${text} ` : text);
