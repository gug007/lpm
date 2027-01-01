type Column<Key extends string> = { key: Key; label: string };

type Row<Key extends string> = { name: string } & Record<Key, string>;

export type GlanceTableProps<Key extends string> = {
  columns: Column<Key>[];
  rows: Row<Key>[];
  // The app the others are read against, when the list has one.
  referenceName?: string;
};

export const glanceTone = (name: string, referenceName?: string): string =>
  name === referenceName
    ? "bg-gray-50/80 dark:bg-white/[0.025]"
    : name === "lpm"
      ? "bg-gray-100/70 dark:bg-white/[0.04]"
      : "";
