import Image from "next/image";
import { FEATURE_SHOTS, type FeatureShotId } from "./feature-shots";

type Props = {
  id: FeatureShotId;
  selected: boolean;
};

// Beside the list on a computer, under its own row on a phone. There the
// pictures of the open group stay stacked, so choosing a feature fades to one
// that has already loaded.
export function FeatureShotImage({ id, selected }: Props) {
  const { alt, focus } = FEATURE_SHOTS[id];
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-linear-to-br from-slate-200 via-slate-300 to-indigo-200 pl-3 pt-3 ring-1 ring-black/5 dark:from-gray-700 dark:via-gray-800 dark:to-gray-900 dark:ring-white/10 lg:absolute lg:inset-y-0 lg:left-[23.25rem] lg:right-0 lg:block lg:rounded-3xl lg:pl-6 lg:pt-6 lg:transition-[opacity,visibility] lg:duration-200 motion-reduce:transition-none ${
        selected ? "mb-2 mt-2 lg:my-0" : "hidden lg:invisible lg:opacity-0"
      }`}
    >
      <Image
        src={`/features/${id}.webp`}
        alt={alt}
        width={1444}
        height={900}
        sizes="(min-width: 1024px) 722px, 640px"
        style={{ objectPosition: focus }}
        className="aspect-[8/7] w-full rounded-tl-xl bg-[#1e1e1e] object-cover shadow-[0_20px_50px_-12px_rgba(17,24,39,0.45)] sm:aspect-[16/10] lg:aspect-auto lg:h-full lg:!object-left-top"
      />
    </div>
  );
}
