import type { ProfileInfo } from "../../types";
import { ChipToggles } from "./ChipToggles";
import { ServiceField } from "./ServiceField";

interface StartsWithFieldProps {
  profiles: ProfileInfo[];
  // The profile Start runs, or "" when it runs every service.
  startProfile: string;
  value: string[];
  onChange: (next: string[]) => void;
}

// The profiles a service starts with. Without any, Start runs every service,
// so there is nothing to pick.
export function StartsWithField({ profiles, startProfile, value, onChange }: StartsWithFieldProps) {
  if (profiles.length === 0) return null;
  return (
    <ServiceField
      label="Starts with"
      hint={startProfile ? `Start runs the ${startProfile} profile.` : "Start runs every service."}
    >
      <ChipToggles options={profiles.map((p) => p.name)} value={value} onChange={onChange} />
    </ServiceField>
  );
}
