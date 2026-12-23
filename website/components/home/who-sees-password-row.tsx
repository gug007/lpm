import { WhoSeesPasswordCell } from "./who-sees-password-cell";
import { MODES, type Holder } from "./who-sees-password-data";

export function WhoSeesPasswordRow({ holder }: { holder: Holder }) {
  return (
    <tr className="border-t border-gray-200 dark:border-gray-800">
      <th scope="row" className="py-3 pl-4 pr-1 font-normal sm:py-3.5 sm:pl-7 sm:pr-4">
        <span className="flex items-center gap-3.5">
          <span
            className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:flex ${holder.tile}`}
          >
            {holder.art}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-gray-950 sm:text-[15px] dark:text-white">
              {holder.name}
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-gray-600 dark:text-gray-400">
              {holder.note}
            </span>
          </span>
        </span>
      </th>
      {MODES.map(({ mode }) => (
        <WhoSeesPasswordCell key={mode} mode={mode} status={holder.status[mode]} />
      ))}
    </tr>
  );
}
