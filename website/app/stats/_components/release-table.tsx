import {
  DOWNLOAD_OS_ORDER,
  DOWNLOADS_BY_OS,
  OS_NAMES,
  type DownloadPlatform,
} from "@/lib/downloads";
import type { ReleaseStat } from "@/lib/github-stats";
import { dateFmt, numberFmt } from "./format";

type Column = { name: string; builds: DownloadPlatform[]; className?: string };

// A phone has room for a column a system; from md up the builds take their place.
const COLUMNS: Column[] = DOWNLOAD_OS_ORDER.flatMap((os): Column[] => {
  const entries = DOWNLOADS_BY_OS[os];
  const system = { name: OS_NAMES[os], builds: entries.map(({ platform }) => platform) };
  if (entries.length === 1) return [system];
  return [
    { ...system, className: "md:hidden" },
    ...entries.map(({ choiceLabel, platform }) => ({
      name: choiceLabel,
      builds: [platform],
      className: "max-md:hidden",
    })),
  ];
});

function downloads({ assets }: ReleaseStat, builds: DownloadPlatform[]): string {
  const found = assets.filter(({ platform }) => builds.includes(platform));
  if (found.length === 0) return "–";
  return numberFmt.format(found.reduce((sum, asset) => sum + asset.downloads, 0));
}

// Hundreds of rows, so the styling sits on the table and each row stays bare.
export function ReleaseTable({ releases, label }: { releases: ReleaseStat[]; label: string }) {
  return (
    <div className="overflow-clip rounded-2xl border border-gray-200 dark:border-gray-800">
      <table
        aria-label={label}
        className="w-full text-[13px] md:text-sm [&_:is(td,th)]:px-1.5 [&_:is(td,th)]:py-[9px] [&_:is(td,th)]:text-right [&_:is(td,th)]:whitespace-nowrap md:[&_:is(td,th)]:px-2 [&_:is(td,th):first-child]:pl-4 [&_:is(td,th):first-child]:text-left md:[&_:is(td,th):first-child]:pl-5 [&_:is(td,th):last-child]:pr-4 md:[&_:is(td,th):last-child]:pr-5 [&_a]:font-semibold [&_a]:text-gray-900 [&_a:hover]:underline dark:[&_a]:text-gray-100 [&_tbody_span]:text-xs [&_tbody_span]:text-gray-500 max-md:[&_tbody_span]:block md:[&_tbody_span]:ml-2 dark:[&_tbody_span]:text-gray-400 [&_tbody_th]:font-normal [&_tbody_tr]:border-t [&_tbody_tr]:border-gray-100 dark:[&_tbody_tr]:border-gray-800/60 [&_td]:tabular-nums [&_td]:text-gray-600 dark:[&_td]:text-gray-400 [&_td:last-child]:font-semibold [&_td:last-child]:text-gray-900 dark:[&_td:last-child]:text-gray-100"
      >
        <thead className="text-xs text-gray-500 dark:text-gray-400 [&_th]:sticky [&_th]:top-14 [&_th]:bg-gray-50 [&_th]:font-medium [&_th]:shadow-[0_1px_0_var(--color-gray-200)] dark:[&_th]:bg-[#181818] dark:[&_th]:shadow-[0_1px_0_var(--color-gray-800)]">
          <tr>
            <th scope="col">Release</th>
            {COLUMNS.map(({ name, className }) => (
              <th key={name} scope="col" className={className}>
                {name}
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {releases.map((release) => (
            <tr key={release.tag}>
              <th scope="row">
                <a href={release.url}>{release.tag}</a>
                {release.publishedAt && (
                  <span>{dateFmt.format(new Date(release.publishedAt))}</span>
                )}
              </th>
              {COLUMNS.map(({ name, builds, className }) => (
                <td key={name} className={className}>
                  {downloads(release, builds)}
                </td>
              ))}
              <td>{numberFmt.format(release.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
