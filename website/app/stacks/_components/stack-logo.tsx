import Image from "next/image";

const TILE =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border";

// The tile stays white in dark mode: the logos are the versions made for a
// light background, and their owners ask for them not to be recolored.
export function StackLogo({ name, logo }: { name: string; logo: string | null }) {
  if (logo) {
    return (
      <span className={`${TILE} border-gray-200 bg-white dark:border-transparent`}>
        <Image src={logo} alt="" width={28} height={28} unoptimized className="h-7 w-7 object-contain" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`${TILE} border-gray-200 bg-gray-50 text-[15px] font-semibold text-gray-600 dark:border-gray-800 dark:bg-white/[0.06] dark:text-gray-300`}
    >
      {name.slice(0, 2)}
    </span>
  );
}
