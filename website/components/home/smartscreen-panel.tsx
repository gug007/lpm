import type { ReactNode } from "react";

type Props = {
  step: number;
  choose: string;
  // What the drawing shows, for anyone who can't see it.
  alt: string;
  children: ReactNode;
  buttons: ReactNode;
};

export function SmartScreenPanel({
  step,
  choose,
  alt,
  children,
  buttons,
}: Props) {
  return (
    <li className="flex flex-col">
      <div
        role="img"
        aria-label={alt}
        className="flex min-h-40 flex-1 flex-col rounded-lg bg-[#0b5cad] p-4 text-[12px] leading-relaxed text-white"
      >
        <p className="text-[15px] font-semibold tracking-tight">
          Windows protected your PC
        </p>
        <div className="mt-2">{children}</div>
        <div className="mt-auto flex justify-end gap-2 pt-4">{buttons}</div>
      </div>
      <p className="mt-2.5 flex items-center gap-2 text-[13px] text-gray-600 dark:text-gray-300">
        <span
          aria-hidden="true"
          className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-700 dark:bg-white/[0.08] dark:text-gray-200"
        >
          {step}
        </span>
        <span>
          Choose{" "}
          <strong className="font-semibold text-gray-900 dark:text-white">
            {choose}
          </strong>
        </span>
      </p>
    </li>
  );
}
