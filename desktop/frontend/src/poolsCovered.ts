import { listPhrase } from "./cronDescribe";
import type { PoolView } from "./store/claudePool";

const MAX_NAMES = 4;

/** The projects pools stand for: "saas-app, docs-site and every project without
 *  its own accounts". `short` counts the ones past the first few. */
export function poolsCovered(views: PoolView[], nameOf: (project: string) => string, short = true): string {
  const names = views.flatMap((v) => (v.project ? [nameOf(v.project)] : []));
  const shown = short && names.length > MAX_NAMES ? names.slice(0, MAX_NAMES - 1) : names;
  const more = names.length - shown.length;
  return listPhrase([
    ...shown,
    ...(more > 0 ? [`${more} more`] : []),
    ...(views.some((v) => !v.project) ? ["every project without its own accounts"] : []),
  ]);
}
