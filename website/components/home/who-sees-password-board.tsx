import { HOLDERS, MODES, MODE_TONE, holds } from "./who-sees-password-data";
import { WhoSeesPasswordRow } from "./who-sees-password-row";

// Both answers side by side: the point is the comparison, so neither one waits
// behind a switch.
export function WhoSeesPasswordBoard() {
  return (
    <div className="overflow-hidden rounded-[20px] border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]">
      <table className="w-full table-fixed border-collapse text-left">
        <thead>
          <tr className="bg-gray-50 dark:bg-white/[0.03]">
            <th
              scope="col"
              className="w-[36%] py-4 align-bottom sm:align-middle pl-4 pr-1 text-[13px] font-semibold leading-snug text-gray-900 sm:py-5 sm:pl-7 sm:pr-4 sm:text-[15px] dark:text-white"
            >
              Who gets your password
            </th>
            {MODES.map(({ mode, label }) => (
              <th key={mode} scope="col" className="px-1.5 py-4 align-top font-normal sm:px-4 sm:py-5 sm:align-middle">
                <span className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:items-center sm:gap-3 sm:text-left">
                  <span
                    className={`text-4xl font-extrabold leading-none tracking-tight tabular-nums sm:text-5xl ${MODE_TONE[mode].text}`}
                  >
                    {HOLDERS.filter((h) => holds(h.status[mode].tone)).length}
                  </span>
                  <span className="text-[13px] leading-snug text-gray-600 sm:text-sm dark:text-gray-400">
                    <span className="block font-semibold text-gray-900 sm:text-[15px] dark:text-white">
                      {label}
                    </span>
                    places it ends up
                  </span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {HOLDERS.map((holder) => (
            <WhoSeesPasswordRow key={holder.name} holder={holder} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
