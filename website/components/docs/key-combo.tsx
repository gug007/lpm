import { Fragment } from "react";
import { keyCombos } from "./shortcut-keys";

const CAP =
  "inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-gray-200 bg-white px-1.5 font-sans text-[12px] leading-none font-medium text-gray-800 shadow-[0_1px_0_0_rgb(0_0_0/0.12)] dark:border-gray-700 dark:bg-white/[0.06] dark:text-gray-100 dark:shadow-[0_1px_0_0_rgb(0_0_0/0.6)]";

export function KeyCombo({ keys }: { keys: string }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
      {keyCombos(keys).map((combo, i) => (
        <Fragment key={i}>
          {combo.joiner && (
            <span className="text-[12px] text-gray-500 dark:text-gray-400">
              {combo.joiner}
            </span>
          )}
          <kbd className="inline-flex gap-1">
            {combo.keys.map((key) => (
              <kbd key={key} className={CAP}>
                {key}
              </kbd>
            ))}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}
