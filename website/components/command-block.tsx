import { CopyButton } from "./copy-button";

const SIZE = {
  md: "px-3 py-2 text-[12.5px]",
  sm: "px-2.5 py-1.5 text-[12px]",
} as const;

export function CommandBlock({
  children,
  size = "md",
  className = "",
}: {
  children: string;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <span
      className={`flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 pr-1 dark:border-gray-800 dark:bg-black/30 ${className}`}
    >
      <code
        tabIndex={0}
        className={`block min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap rounded-lg font-mono text-gray-800 dark:text-gray-200 ${SIZE[size]}`}
      >
        {children}
      </code>
      <CopyButton text={children} label="Copy command" />
    </span>
  );
}
