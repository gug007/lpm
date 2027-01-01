const FILE = "file:";

/** The reading's `source` for a file read in the file viewer. */
export const fileSource = (absPath: string): string => FILE + absPath;

/** A file's reading has its player in the viewer, so the chat's players leave it alone. */
export const isFileSource = (source: string | null): boolean => source?.startsWith(FILE) ?? false;
