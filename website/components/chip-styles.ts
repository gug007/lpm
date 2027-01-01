// The round toggle chips a filter row is made of, one look across the site.
const SHAPE = "inline-flex items-center rounded-full border font-medium transition-colors";
export const CHIP = `${SHAPE} min-h-8 px-3 text-[12.5px]`;
// For chips that are mostly tapped.
export const CHIP_LARGE = `${SHAPE} min-h-10 px-3.5 text-[13px]`;
export const CHIP_ON =
  "border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900";
export const CHIP_OFF =
  "border-gray-200 text-gray-600 hover:border-gray-400 hover:text-gray-900 dark:border-gray-800 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:text-white";
