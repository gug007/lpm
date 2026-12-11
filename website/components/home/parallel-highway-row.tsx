import type { ReactNode } from "react";

type Props = {
  title: string;
  subtitle: string;
  lpm?: boolean;
  side: ReactNode;
  children: ReactNode;
};

export function HighwayRow({ title, subtitle, lpm = false, side, children }: Props) {
  return (
    <div
      className={`grid gap-4 rounded-2xl p-5 sm:p-6 lg:grid-cols-[180px_minmax(0,1fr)_190px] lg:items-center lg:gap-6 ${
        lpm
          ? "border-[1.5px] border-gray-900 dark:border-gray-300"
          : "border border-gray-200 bg-gray-50/70 dark:border-gray-800 dark:bg-white/[0.02]"
      }`}
    >
      <div>
        <h3 className="text-[17px] font-bold tracking-tight text-gray-900 dark:text-white">
          {title}
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
      </div>
      {children}
      {side}
    </div>
  );
}
