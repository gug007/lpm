import { listPhrase } from "./cronDescribe";

const NAMED = 3;

/** "shop, docs and api", or for a long list "shop, docs, api and 4 more projects". */
export function projectNames(names: string[]): string {
  const more = names.length - NAMED;
  return listPhrase(more > 1 ? [...names.slice(0, NAMED), `${more} more projects`] : names);
}
