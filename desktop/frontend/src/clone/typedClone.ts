import { cloneInput, type CloneInput } from "./cloneInput";
import { REFUSED_IN_CLONE_URL } from "./gitRemote";

const OWNER_REPO = /^[a-z0-9][a-z0-9-]{0,38}\/(?!\.{1,2}$)[\w.-]+$/i;
const CLONE_URL = /^(?:https?|ssh|git):\/\/[^\s/]/;
const SCP_URL = /^[^\s@]*@[^\s:]+:\S/;

export const NOT_A_REPOSITORY = "This isn't a repository. Enter a URL, owner/repo or a git clone command.";

// What the clone field's text clones: as cloneInput reads it, and owner/repo as
// a GitHub repository. The clipboard offer stays with cloneInput, since a
// copied "src/app" is far more often a path.
export function typedClone(text: string): CloneInput {
  const input = cloneInput(text);
  return OWNER_REPO.test(input.url) ? { ...input, url: `https://github.com/${input.url}` } : input;
}

// Whether lpm can clone it, by the desktop's own rule (projects_crud validate_clone_url).
export function isCloneUrl(url: string): boolean {
  return !REFUSED_IN_CLONE_URL.test(url) && !/\s/.test(url) && (CLONE_URL.test(url) || SCP_URL.test(url));
}

// The address behind text that doesn't spell it out, or "" when there's nothing to add.
export function impliedCloneUrl(text: string): string {
  const { url } = typedClone(text);
  return url !== text.trim() && isCloneUrl(url) ? url : "";
}
