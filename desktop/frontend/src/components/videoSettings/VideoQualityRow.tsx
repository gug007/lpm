import { useNoVideoQuality } from "../../hooks/useVideoQuality";
import { VIDEO_QUALITY_INFO, type VideoQuality } from "../../videoQuality";
import { SettingsRow } from "../SettingsRow";
import { VideoQualityChoice } from "../VideoQualityChoice";

// The quality new videos start with, and what it changes about them.
export function VideoQualityRow({ value, onChange }: { value: VideoQuality; onChange: (quality: VideoQuality) => void }) {
  const none = useNoVideoQuality();
  const info = VIDEO_QUALITY_INFO[value];
  const facts = [
    { label: "Recording", fact: info.recording },
    { label: "Picture", fact: info.picture },
    { label: "Names on screen", fact: info.names, warns: value === "low" },
  ];
  return (
    <SettingsRow
      label="Default quality"
      description={none ? "Update the explaincast skill to pick a quality" : info.about}
      footer={
        <dl className="mt-3 grid grid-cols-3 gap-3 rounded-lg bg-[var(--bg-hover)] px-3 py-2.5 text-[11px] leading-snug">
          {facts.map(({ label, fact, warns }) => (
            <div key={label} className="min-w-0">
              <dt className="text-[var(--text-muted)]">{label}</dt>
              <dd className={`m-0 mt-0.5 ${warns ? "text-[var(--accent-amber-text)]" : "text-[var(--text-primary)]"}`}>{fact}</dd>
            </div>
          ))}
        </dl>
      }
    >
      <VideoQualityChoice value={value} onChange={onChange} />
    </SettingsRow>
  );
}
