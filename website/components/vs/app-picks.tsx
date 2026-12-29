type AppPick = {
  name: string;
  href: string;
  bestFor: string;
  why: string;
  goodToKnow: string;
  price: string;
  license: string;
  runsOn: string;
};

type Props = {
  picks: AppPick[];
};

const LINK_CLASS =
  "underline underline-offset-2 decoration-gray-300 hover:text-gray-900 hover:decoration-gray-500 dark:decoration-gray-600 dark:hover:text-white";

export function AppPicks({ picks }: Props) {
  return (
    <ol className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
      {picks.map((app, i) => (
        <li
          key={app.name}
          className="grid gap-x-6 gap-y-1.5 px-5 py-5 md:grid-cols-[10rem_14rem_1fr] md:items-baseline"
        >
          <div className="flex items-baseline gap-2.5">
            <span className="w-5 shrink-0 text-xs tabular-nums text-gray-400 dark:text-gray-500">
              {i + 1}
            </span>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {app.href.startsWith("/") ? (
                app.name
              ) : (
                <a
                  href={app.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK_CLASS}
                >
                  {app.name}
                </a>
              )}
            </h3>
          </div>
          <p className="pl-[1.875rem] text-sm font-medium text-gray-700 md:pl-0 dark:text-gray-300">
            {app.bestFor}
          </p>
          <div className="pl-[1.875rem] text-sm leading-relaxed text-gray-600 md:pl-0 dark:text-gray-400">
            <p>{app.why}</p>
            <p className="mt-1.5 text-gray-500 dark:text-gray-500">
              {app.goodToKnow}
            </p>
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-500">
              {app.price === "$0" ? "Free" : app.price} · {app.license} ·{" "}
              {app.runsOn}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
