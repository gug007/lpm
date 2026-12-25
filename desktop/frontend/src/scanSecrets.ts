import { GitScanSecrets } from "../bridge/commands";
import type { PickedParts } from "./commitParts";
import { findingPlace, type SecretFinding } from "./secretScan";
import { listPhrase } from "./cronDescribe";

const NAMED = 2;

/** Keys and .env files in what a commit of `files` and `parts` adds. A computer
 *  on an older lpm has no scan to run; that mustn't stop a commit. */
export async function scanSecrets(
  projectPath: string,
  files: string[],
  parts: PickedParts[] = [],
): Promise<SecretFinding[]> {
  return ((await GitScanSecrets(projectPath, files, parts).catch(() => null)) ?? []) as SecretFinding[];
}

/** "This commit may contain a secret: .env.local (Environment file)". */
export function secretsText(findings: SecretFinding[]): string {
  const named = findings.slice(0, NAMED).map((f) => `${findingPlace(f)} (${f.rule})`);
  const more = findings.length - named.length;
  const what = findings.length === 1 ? "a secret" : `${findings.length} secrets`;
  return `This commit may contain ${what}: ${listPhrase(more > 0 ? [...named, `${more} more`] : named)}`;
}
