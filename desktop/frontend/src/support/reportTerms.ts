// The few words of a report that GitHub's search gets, to find the same report
// there: the ones most likely to name the bug, such as an error code, a port
// or a feature, never a path, an address or one of the user's project names.
import { replaceNames } from "./supportAttachments";

const MAX_TERMS = 3;

const COMMON = new Set(
  `about above after again against all also always and any anymore anything are around because been before being below
  between both but can cannot cant could did didnt does doesnt doing done dont down during each either else even ever
  every everything few for from get gets getting got had has have having her here him his how however into isnt its
  itself just keep keeps know like lpm make makes many may maybe might more most much must need needs never nothing now
  off once only other our out over own please pretty quite rather really same see seems seem should since some
  something sometimes still such than that the their them then there these they thing things this those though through
  too try tried trying under until upon very want wants was wasnt way were what whatever when where whether which while
  who why will with without wont work works working worked would wouldnt yes yet you your app bug bugs issue issues
  problem problems help thanks thank hello hey hi happen happens happened instead again also able unable use used using`.split(
    /\s+/,
  ),
);

const WORD = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;

function weight(word: string): number {
  if (/\d/.test(word) || /[._]/.test(word) || /^[A-Z]{3,}$/.test(word) || /[a-z][A-Z]/.test(word)) return 3;
  if (word.length >= 7) return 2;
  return 1;
}

export function reportTerms(report: string, projectNames: string[] = []): string[] {
  const seen = new Set<string>();
  const words: { word: string; weight: number; at: number }[] = [];
  for (const raw of replaceNames(report, projectNames, " ").split(/\s+/)) {
    if (/[/\\:@=]/.test(raw)) continue;
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]/g, "");
    const key = word.toLowerCase();
    if (word.length < 3 || word.length > 40 || !WORD.test(word)) continue;
    if (COMMON.has(key) || seen.has(key)) continue;
    seen.add(key);
    words.push({ word, weight: weight(word), at: words.length });
  }
  return words
    .sort((a, b) => b.weight - a.weight || a.at - b.at)
    .slice(0, MAX_TERMS)
    .map(({ word }) => word);
}
