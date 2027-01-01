import type { FixWay } from "./fix-data";
import FixSteps from "./fix-steps";

export default function FixWayCard({ name, note, steps }: FixWay) {
  return (
    <div className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800">
      <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">{name}</h3>
      <FixSteps steps={steps} className="mt-3 space-y-3" />
      <p className="mt-3 text-[13px] text-gray-500 dark:text-gray-400">{note}</p>
    </div>
  );
}
