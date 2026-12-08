import { SectionHeader } from "@/components/section-header";
import type { Feature } from "./features-data";
import WatchScreen from "./watch-screen";

export default function FeatureSection({
  feature,
  tinted,
}: {
  feature: Feature;
  tinted: boolean;
}) {
  const { id, eyebrow, title, description, legend, shots } = feature;
  return (
    <section
      id={id}
      className={`scroll-mt-20 py-16 sm:py-20 ${tinted ? "bg-gray-50 dark:bg-white/[0.02]" : ""}`}
    >
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader eyebrow={eyebrow} title={title} description={description} className="mb-10" />
        <div className="rounded-3xl bg-[radial-gradient(120%_90%_at_50%_0%,#1f2937_0%,#111113_65%)] px-5 py-9 sm:px-10 sm:py-11">
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-10 sm:gap-x-10">
            {shots.map((shot) => (
              <li key={shot.src} className="w-[calc(50%-0.75rem)] max-w-[176px] sm:w-44">
                <WatchScreen {...shot} />
              </li>
            ))}
          </ul>
          {legend && (
            <ul className="mx-auto mt-10 grid max-w-2xl gap-3 border-t border-white/10 pt-8 text-left text-sm sm:grid-cols-3 sm:gap-6">
              {legend.map(({ label, body, tone }) => (
                <li key={label}>
                  <span className={`font-semibold ${tone}`}>{label}</span>
                  <span className="text-gray-400">: {body}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
