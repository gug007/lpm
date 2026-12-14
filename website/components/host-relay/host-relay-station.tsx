import type { ReactNode } from "react";

type Props = {
  label: string;
  sub: string;
  className?: string;
  children: ReactNode;
};

export function RelayStation({ label, sub, className = "", children }: Props) {
  return (
    <div className={`flex flex-col items-center ${className}`}>
      {children}
      <p className="mt-4 text-center text-sm font-semibold text-gray-900 dark:text-gray-100">
        {label}
      </p>
      <p className="mt-0.5 text-center text-xs text-gray-500 dark:text-gray-400">{sub}</p>
    </div>
  );
}
