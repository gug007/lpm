// A to-do's images. Its text is the prompt as an agent reads it, so an image
// rides in it as a path (promptWithImagePaths); the backend keeps a copy of a
// temp one (todos_images.rs). These read the paths back out, for the views.

import { isImagePath, quoteImagePathForPaste, type ComposerValue } from "./composerValue";
import { isRootedPath } from "./path";

export interface TodoPart {
  text: string;
  // The image's path, numbered from 1 through the whole text; null for words.
  image: string | null;
  index: number;
}

// A word, or a double-quoted one: how a paste quotes a path with spaces. Each
// character inside the quotes can be read only one way, so a run of
// backslashes with no closing quote can't backtrack exponentially.
const WORD_RE = /(?<!\S)(?:"((?:\\["\\]|\\(?!["\\])|[^"\\\n])*)"(?!\S)|\S+)/g;

function imageIn(word: string, quoted: string | undefined): string | null {
  const path = quoted === undefined ? word : quoted.replace(/\\(["\\])/g, "$1");
  return isImagePath(path) && isRootedPath(path) ? path : null;
}

function parts(text: string): TodoPart[] {
  const out: TodoPart[] = [];
  let last = 0;
  let index = 1;
  for (const m of text.matchAll(WORD_RE)) {
    const image = imageIn(m[0], m[1]);
    if (!image) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index), image: null, index: 0 });
    out.push({ text: m[0], image, index: index++ });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), image: null, index: 0 });
  return out;
}

// Every image the text names, in order.
export function todoImages(text: string): string[] {
  return parts(text).flatMap((p) => (p.image ? [p.image] : []));
}

// The title line, its images among its words.
export function todoTitleParts(text: string): TodoPart[] {
  return parts(text.split("\n", 1)[0].trim());
}

export const todoImageLabel = (index: number) => `Image ${index}`;

// The title as plain words, each image named the way its chip is.
export function todoTitle(text: string): string {
  return todoTitleParts(text)
    .map((p) => (p.image ? todoImageLabel(p.index) : p.text))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

const TOKEN_RE = /\[Image #(\d+)\]/g;

// The text as the panel's field edits it: each image the chip the composer
// writes it as.
export function todoEditable(text: string): ComposerValue {
  const all = parts(text);
  return {
    text: all.map((p) => (p.image ? `[Image #${p.index}]` : p.text)).join(""),
    images: all.flatMap((p) => (p.image ? [{ token: p.index, path: p.image }] : [])),
    pending: false,
  };
}

// Back from the field: each chip its path again, a word of its own.
export function todoFromEditable(value: ComposerValue): string {
  const paths = new Map(value.images.map((im) => [im.token, im.path]));
  return value.text
    .replace(TOKEN_RE, (token, n: string, at: number, whole: string) => {
      const path = paths.get(Number(n));
      if (path === undefined) return token;
      const end = at + token.length;
      const lead = at > 0 && !/\s/.test(whole[at - 1]) ? " " : "";
      const tail = end < whole.length && !/\s/.test(whole[end]) ? " " : "";
      return `${lead}${quoteImagePathForPaste(path)}${tail}`;
    })
    .trim();
}

// The images an edited text still holds, in the order they sit.
export function editedImages(value: ComposerValue): string[] {
  const paths = new Map(value.images.map((im) => [im.token, im.path]));
  return [...value.text.matchAll(TOKEN_RE)].flatMap((m) => {
    const path = paths.get(Number(m[1]));
    return path && isImagePath(path) ? [path] : [];
  });
}
