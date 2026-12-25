// The kinds of thing the Disk space page lists. src-tauri/src/disk.rs has the
// same ones, by the same names.

export type DiskGroupId =
  | "build"
  | "packages"
  | "runs"
  | "caches"
  | "previews"
  | "docker"
  | "simulators"
  | "emulators"
  | "runtimes"
  | "recent"
  | "copies";

export interface DiskGroup {
  id: DiskGroupId;
  // Whether lpm may pick from it by itself.
  safe: boolean;
  name: string;
  text: string;
  // What goes with it for good.
  gone?: string;
  // What stops working until someone brings it back by hand.
  stops?: string;
  // Only one at a time, never all of it with one tick.
  single?: boolean;
}

const SIMULATORS_GONE = "the simulators, with their apps and sign-ins.";

export const GROUPS: readonly DiskGroup[] = [
  { id: "build", safe: true, name: "Build files", text: "Your next build makes them again" },
  { id: "runs", safe: true, name: "Old test runs", text: "Copies lpm made to run your tests" },
  { id: "caches", safe: true, name: "Download caches", text: "Kept to install faster" },
  { id: "packages", safe: false, name: "Installed packages", text: "Installed again when you next start the project" },
  {
    id: "docker",
    safe: false,
    name: "Docker build cache",
    text: "Your next image build takes longer. Images, containers and volumes stay",
  },
  {
    id: "previews",
    safe: false,
    name: "Simulator pictures",
    text: "Lock screen pictures, which iOS makes again. Apps and sign-ins stay",
  },
  {
    id: "runtimes",
    safe: false,
    name: "Old iOS versions",
    text: "Their simulators weren't opened for over a month",
    stops: "simulators on those iOS versions, until you download the version again in Xcode.",
  },
  {
    id: "simulators",
    safe: false,
    name: "Unused simulators",
    text: "Not opened for over a month. Can't be restored",
    gone: SIMULATORS_GONE,
  },
  {
    id: "emulators",
    safe: false,
    name: "Unused Android emulators",
    text: "Not started for over a month. Can't be restored",
    gone: "the Android emulators, with their apps and sign-ins.",
  },
  {
    id: "copies",
    safe: false,
    name: "Finished project copies",
    text: "Their pull requests are merged. Can't be restored",
    gone: "the project copies, with their .env files. Their work is already merged.",
  },
  {
    id: "recent",
    safe: false,
    name: "Simulators you use",
    text: "Opened in the last month. Can't be restored",
    gone: SIMULATORS_GONE,
    single: true,
  },
];

export const DISK_GROUP_NAMES = Object.fromEntries(GROUPS.map((g) => [g.id, g.name])) as Record<DiskGroupId, string>;

export const isSafeGroup = (id: DiskGroupId) => GROUPS.some((g) => g.id === id && g.safe);
