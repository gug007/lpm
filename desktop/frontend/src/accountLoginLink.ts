import { stripAnsi } from "./components/terminal/filterLines";

const LINK =
  /https:\/\/(?:claude\.ai|(?:[\w-]+\.)?claude\.com|(?:[\w-]+\.)?anthropic\.com|auth\.openai\.com)\/[^\s"'<>]*(?:oauth\/authorize\?[^\s"'<>]+|codex\/device)(?=\s)/g;

// A newer `claude` prints a short link, its query one token and no parameters.
const SHORT = /\?[\w-]{40,}$/;
// Codex's page for a code typed in by hand carries nothing to be cut.
const DEVICE = /\/codex\/device$/;

function isWhole(url: string): boolean {
  return SHORT.test(url) || DEVICE.test(url) || (/[?&]code_challenge=/.test(url) && /[?&]state=/.test(url));
}

/** The sign-in link in what `claude` or `codex` has printed so far, for opening
 *  somewhere other than the browser it opened by itself. One cut short by a line
 *  break is left out: it wouldn't sign anyone in. */
export function accountLoginLink(output: string): string | null {
  const whole = [...stripAnsi(output).matchAll(LINK)].map((m) => m[0]).filter(isWhole);
  return whole.at(-1) ?? null;
}
