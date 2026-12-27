import type { UseFormRegisterReturn } from "react-hook-form";
import { modalErrorInputClass } from "../../forms/styles";
import type { ServiceInfo } from "../../types";
import { PortClaimNote } from "./PortClaimNote";
import { PortConflictPicker } from "./PortConflictPicker";
import { ServiceField } from "./ServiceField";
import { usePortClaim } from "./usePortClaim";

interface ServicePortFieldProps {
  projectName: string;
  // The project's other services, whose ports this one would clash with.
  others: readonly ServiceInfo[];
  editing?: ServiceInfo | null;
  // As typed, and as a number once it is a port (0 until then).
  typed: string;
  port: number;
  invalid: boolean;
  field: UseFormRegisterReturn;
  onUsePort: (port: number) => void;
  portConflict: string;
  onPortConflict: (value: string) => void;
  inputClass: string;
}

const HINT = "Lets lpm warn you when it is taken, and give each duplicate its own.";

// The port a service listens on, who else has it, and what a start does when
// it is busy.
export function ServicePortField({
  projectName,
  others,
  editing,
  typed,
  port,
  invalid,
  field,
  onUsePort,
  portConflict,
  onPortConflict,
  inputClass,
}: ServicePortFieldProps) {
  const savedPort = editing ? (editing.configPort ?? editing.port) : 0;
  const taken = usePortClaim({ projectName, services: others, port, savedPort });
  const hint = editing?.configPort ? `${HINT} This copy runs it on ${editing.port}.` : HINT;
  const tone = invalid ? modalErrorInputClass : taken ? "border-[var(--accent-amber)]/70!" : "";
  return (
    <>
      <div>
        <ServiceField label="Port" optional hint={taken ? undefined : hint}>
          <input placeholder="3000" inputMode="numeric" className={`${inputClass} ${tone}`} {...field} />
        </ServiceField>
        {taken && <PortClaimNote port={port} {...taken} onUsePort={onUsePort} />}
      </div>
      {typed.trim() && <PortConflictPicker value={portConflict} onChange={onPortConflict} verb="start" />}
    </>
  );
}
