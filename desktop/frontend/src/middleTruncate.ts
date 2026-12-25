// Cuts the middle out of a long name so both ends stay readable: a branch's
// prefix says what kind it is, and its ending tells it from its siblings.
export function middleTruncate(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const keep = max - 1;
  const head = Math.floor(keep * 0.45);
  return `${chars.slice(0, head).join("")}…${chars.slice(chars.length - (keep - head)).join("")}`;
}

// Cuts a path's folders and keeps the file's name, which is what tells it apart.
export function middleTruncatePath(path: string, max: number): string {
  if ([...path].length <= max) return path;
  const name = path.slice(path.lastIndexOf("/") + 1);
  const room = max - [...name].length - 2;
  if (room < 1) return middleTruncate(name, max);
  return `${[...path].slice(0, room).join("")}…/${name}`;
}
