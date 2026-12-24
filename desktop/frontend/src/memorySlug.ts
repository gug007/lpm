import { plainLetters } from "./plainLetters";

const SESSION_NAME_MAX = 64;

export const NEEDS_LATIN = "The short name needs a letter from a to z or a number.";

// The short name a memory session's title becomes: its file, and what agents
// continue it by.
export const memorySlug = (title: string) =>
  plainLetters(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SESSION_NAME_MAX);

// Lowercase, dashes for anything else, and no leading dash — the shape the
// backend accepts. A trailing dash survives so "auth-" keeps typing into
// "auth-refactor" instead of collapsing under the user's fingers.
export const normalizeSessionName = (raw: string) =>
  plainLetters(raw)
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, SESSION_NAME_MAX);
