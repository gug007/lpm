// lpm's own column in the comparison tables. The dark tint is solid because the
// header it colors stays put while rows pass under it.
export const LPM_TINT = "bg-emerald-50 dark:bg-[#14211c]";
export const LPM_HEADING = "text-emerald-800 dark:text-emerald-300";

// The comparison tables keep their borders on the cells: with collapsed borders
// a sticky header loses its line as the rows scroll, and can't cast a shadow.
export const TABLE_ROW =
  "[&:not(:last-child)>*]:border-b [&>*]:border-gray-200 dark:[&>*]:border-gray-800";
