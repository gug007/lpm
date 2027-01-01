// What the config export (transfer.rs) takes along by choice (transfer/extras.rs), and
// what it leaves out that someone moving to a new computer would miss.
export const EXPORT_EXTRAS = ["folders", "rewrites", "todos", "memory"] as const;
export type ExportExtra = (typeof EXPORT_EXTRAS)[number];

// To-dos and agent memory start off: an export may go to someone else.
const FIRST: readonly ExportExtra[] = ["folders", "rewrites"];

export const EXPORT_EXTRA_NAME: Record<ExportExtra, string> = {
  folders: "Sidebar folders",
  rewrites: "Refine with AI",
  todos: "To-dos",
  memory: "Agent memory",
};

const LEFT_OUT: Record<ExportExtra, string> = {
  folders: "sidebar folders",
  rewrites: "Refine with AI rewrites",
  todos: "to-dos",
  memory: "agent memory",
};

const listed = new Intl.ListFormat("en-GB", { type: "conjunction" });

// The boxes that are on, from the setting that remembers them.
export function exportExtras(saved: unknown): readonly ExportExtra[] {
  return Array.isArray(saved) ? EXPORT_EXTRAS.filter((extra) => saved.includes(extra)) : FIRST;
}

export const EXPORT_LEAVES_OUT = "Leaves out notes and account sign-ins";

export function exportLeftOut(extras: readonly ExportExtra[]): string {
  const chosen = EXPORT_EXTRAS.filter((extra) => !extras.includes(extra)).map((extra) => LEFT_OUT[extra]);
  return `It leaves out ${listed.format(["notes", ...chosen, "account sign-ins"])}.`;
}
