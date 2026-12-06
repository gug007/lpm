import { LaptopIcon } from "./connections/LaptopIcon";
import { ServerIcon } from "./icons";

export function MachineIcon({ server }: { server: boolean }) {
  return server ? <ServerIcon /> : <LaptopIcon size={14} />;
}
