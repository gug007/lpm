import type { ServiceInfo } from "./types";

// What adding a folder writes when nothing in it says what to run
// (projects_crud.rs `dev_services`, repo_setup.rs `PLACEHOLDER`).
const PLACEHOLDER_CMD = "echo 'configure me'";

function isPlaceholder(service: ServiceInfo): boolean {
  if (service.cmdMacos || service.cmdLinux || service.cmdWindows) return false;
  return service.cmd.trim() === PLACEHOLDER_CMD;
}

// The placeholder, when it's the only service the project has.
export function placeholderService(services: ServiceInfo[]): ServiceInfo | null {
  return services.length === 1 && isPlaceholder(services[0]) ? services[0] : null;
}
