import Image from "next/image";

export type WatchShot = { src: string; alt: string; caption?: string };

export default function WatchScreen({
  src,
  alt,
  caption,
  priority = false,
  sizes = "176px",
}: WatchShot & { priority?: boolean; sizes?: string }) {
  return (
    <figure className="flex flex-col items-center text-center">
      <Image
        src={src}
        alt={alt}
        width={416}
        height={496}
        sizes={sizes}
        priority={priority}
        className="w-full rounded-[19%/16%] shadow-[0_0_0_5px_#050506,0_0_0_6px_#2c2c31,0_24px_40px_-24px_rgba(0,0,0,0.8)]"
      />
      {caption && (
        <figcaption className="mt-4 text-pretty text-[13px] leading-snug text-gray-400">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
