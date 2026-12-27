import type { ActionEntry, ConfigForm, ProfileEntry, ServiceEntry, TerminalEntry } from "./visualConfigYaml";

export interface ConfigRows {
  services: ServiceEntry;
  actions: ActionEntry;
  terminals: TerminalEntry;
  profiles: ProfileEntry;
}

export type ConfigSectionName = keyof ConfigRows;

export type RemovedRow = {
  [S in ConfigSectionName]: {
    section: S;
    row: ConfigRows[S];
    // How many of the section's rows come before it.
    at: number;
    // The file on disk when it went: a save since then settles it.
    saved: string;
  };
}[ConfigSectionName];

export interface FormWithRemovals {
  // A profile keeps the id of a service that was removed, so Undo puts the
  // service back into its place there.
  form: ConfigForm;
  // Each section's in the order they stood.
  removed: RemovedRow[];
}

export function removeRow(open: FormWithRemovals, section: ConfigSectionName, index: number, saved: string): FormWithRemovals {
  const { form, removed } = open;
  const rows: unknown[] = form[section];
  const taken = { section, row: rows[index], at: index, saved } as RemovedRow;
  const after = (r: RemovedRow) => r.section === section && r.at > index;
  return {
    form: { ...form, [section]: rows.filter((_, i) => i !== index) },
    removed: [
      ...removed.filter((r) => !after(r)),
      taken,
      ...removed.filter(after).map((r) => ({ ...r, at: r.at - 1 })),
    ],
  };
}

export function restoreRow({ form, removed }: FormWithRemovals, taken: RemovedRow): FormWithRemovals {
  const { section, row, at } = taken;
  const rows: unknown[] = form[section];
  const place = removed.indexOf(taken);
  return {
    form: { ...form, [section]: [...rows.slice(0, at), row, ...rows.slice(at)] },
    removed: removed.flatMap((r, i) => {
      if (r === taken) return [];
      return [r.section === section && i > place ? { ...r, at: r.at + 1 } : r];
    }),
  };
}

/** The form with its profiles free of the services in `removed`, as it's written. */
export function withoutRemoved(form: ConfigForm, removed: readonly RemovedRow[]): ConfigForm {
  const gone = new Set(removed.flatMap((r) => (r.section === "services" ? [r.row.id] : [])));
  if (gone.size === 0) return form;
  return { ...form, profiles: form.profiles.map((p) => ({ ...p, services: p.services.filter((id) => !gone.has(id)) })) };
}

/** Lets go of what was removed before the file was last saved. */
export function settleRemovals<T extends FormWithRemovals>(open: T, saved: string): T {
  const stale = open.removed.filter((r) => r.saved !== saved);
  if (stale.length === 0) return open;
  return { ...open, form: withoutRemoved(open.form, stale), removed: open.removed.filter((r) => r.saved === saved) };
}

/** The profiles a removed service left. */
export function profilesLeft(form: ConfigForm, removed: RemovedRow): string[] {
  if (removed.section !== "services") return [];
  const { id } = removed.row;
  return form.profiles.filter((p) => p.key && p.services.includes(id)).map((p) => p.key);
}

/** Open rows by section and position, after the section's row at `index` went
 *  (-1) or one came back there (1). */
export function shiftOpenRows(open: ReadonlySet<string>, section: string, index: number, by: 1 | -1): Set<string> {
  const next = new Set<string>();
  for (const id of open) {
    const [name, position] = id.split(":");
    const i = Number(position);
    if (name !== section || i < index) next.add(id);
    else if (by === 1 || i > index) next.add(`${section}:${i + by}`);
  }
  return next;
}
