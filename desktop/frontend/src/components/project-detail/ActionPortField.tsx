import { portsProblem } from "./actionPorts";
import { CommandField } from "./CommandField";
import { PortConflictPicker } from "./PortConflictPicker";

export function ActionPortField({
  port,
  portConflict,
  onPort,
  onPortConflict,
}: {
  port: string;
  portConflict: string;
  onPort: (value: string) => void;
  onPortConflict: (value: string) => void;
}) {
  return (
    <div className="space-y-3">
      <CommandField
        label="Port"
        hint="Optional. Separate several with spaces or commas."
        value={port}
        onChange={onPort}
        placeholder="3000"
        error={portsProblem(port)}
      />
      {port.trim() && (
        <PortConflictPicker value={portConflict} onChange={onPortConflict} />
      )}
    </div>
  );
}
