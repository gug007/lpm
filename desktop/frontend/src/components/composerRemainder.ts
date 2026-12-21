const plainSpaces = (text: string) => text.replace(/\u00a0/g, " ");

// What a prompt's input keeps once that prompt has gone: nothing when it still
// holds just what was sent, else what was written while its images uploaded. A
// prompt changed anywhere but at its end stays whole, since what's new in it
// can't be told apart.
export function unsentRemainder(sent: string, now: string): string {
  const gone = plainSpaces(sent).trimEnd();
  const field = plainSpaces(now);
  if (field.trimEnd() === gone) return "";
  return field.startsWith(gone) ? now.slice(gone.length).trimStart() : now;
}
