import { stripAnsi } from "./components/terminal/filterLines";

const LINK =
  /https:\/\/(?:claude\.ai|(?:[\w-]+\.)?claude\.com|(?:[\w-]+\.)?anthropic\.com)\/[^\s"'<>]*oauth\/authorize\?[^\s"'<>]+(?=\s)/g;

/** The sign-in link in what `claude` has printed so far, for opening somewhere
 *  other than the browser it opened by itself. One cut short by a line break is
 *  left out: it wouldn't sign anyone in. */
export function claudeLoginLink(output: string): string | null {
  const whole = [...stripAnsi(output).matchAll(LINK)]
    .map((m) => m[0])
    .filter((url) => /[?&]code_challenge=/.test(url) && /[?&]state=/.test(url));
  return whole.at(-1) ?? null;
}
