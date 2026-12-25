// What a read that failed because the file isn't there says: the system's own
// code in Rust's words (ENOENT, ENOTDIR and Windows' ERROR_PATH_NOT_FOUND),
// whatever its language, or `head` on an SSH host.
const MISSING_CODE_RE = /\(os error (?:2|3|20)\)$/;
const MISSING_ON_HOST_RE = /^(?:\S*\/)?head: .*: (?:No such file or directory|Not a directory)$/m;

/** Whether a file couldn't be read because it was moved, renamed or deleted. */
export function isMissingFile(error: string): boolean {
  return MISSING_CODE_RE.test(error.trim()) || MISSING_ON_HOST_RE.test(error);
}
