// About how many syllables a voice takes to say a word as it's written in a
// chat answer, where code sits among the prose: "useReadAloud.ts" is said
// "use read aloud dot T S", and "OpenAI" is "open A I".

const PART = /\p{Lu}{2,}(?![\p{Ll}])|\p{Lu}?\p{Ll}+|\p{Lu}|\p{N}+/gu;
const INNER_DOT = /\p{L}\.(?=\p{L})/gu;

export function syllables(word: string): number {
  const said = word.replace(/['’]/g, "");
  let count = said.match(INNER_DOT)?.length ?? 0;
  for (const [part] of said.matchAll(PART)) count += partSyllables(part);
  return count;
}

function partSyllables(part: string): number {
  if (/^\p{N}+$/u.test(part)) return part.length;
  if (/^\p{Lu}{2,5}s?$/u.test(part)) return part.replace(/s$/, "").length;
  const vowels = part.match(/[aeiouy]+/gi)?.length ?? 0;
  if (vowels === 0) return part.length <= 4 ? part.length : Math.ceil(part.length / 3);
  const silent = vowels > 1 && /[^aeiouyl]e$|[^aeiouytd]ed$|[^aeiouy]es$/i.test(part) ? 1 : 0;
  return vowels - silent;
}
