// The pull request being written for each branch, kept on this computer so
// closing the Create PR dialog doesn't lose it.
const KEY = "lpm:pr-drafts:v1";
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

export interface PrText {
  title: string;
  description: string;
}

export interface PrDraft extends PrText {
  savedAt: number;
}

type Saved = Record<string, PrDraft>;

const keyOf = (projectPath: string, branch: string) => `${projectPath}\n${branch}`;
const hasText = ({ title, description }: PrText) => !!(title.trim() || description.trim());

function isDraft(value: unknown): value is PrDraft {
  const d = value as PrDraft | null;
  return (
    !!d && typeof d.title === "string" && typeof d.description === "string" && typeof d.savedAt === "number"
  );
}

function readSaved(now: number): Saved {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([, d]) => isDraft(d) && hasText(d) && now - d.savedAt < KEEP_MS),
    );
  } catch {
    return {};
  }
}

export function prDraft(projectPath: string, branch: string, now = Date.now()): PrDraft | null {
  return readSaved(now)[keyOf(projectPath, branch)] ?? null;
}

export function savePrDraft(projectPath: string, branch: string, text: PrText, now = Date.now()): void {
  const saved = readSaved(now);
  if (hasText(text)) saved[keyOf(projectPath, branch)] = { ...text, savedAt: now };
  else delete saved[keyOf(projectPath, branch)];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* a convenience only */
  }
}

export function clearPrDraft(projectPath: string, branch: string): void {
  savePrDraft(projectPath, branch, { title: "", description: "" });
}
