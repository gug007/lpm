import { measureEach } from "./components/measureEach";
import { lookIn, readPicksOn, readPlaces } from "./diskApi";
import { comesBack } from "./diskGroups";
import { afterCleaning, groupRows, type DiskItem, type DiskLook, type DiskPlace } from "./diskItems";
import { NO_PICKS, type DiskPicks } from "./diskPicks";
import { useDisk } from "./store/disk";

const KEEP_MS = 10 * 60_000;

const remembered = new Map<string, { bytes: number; at: number }>();

const added = (items: readonly DiskItem[], picks: DiskPicks) =>
  groupRows(items, picks).reduce((n, group) => n + (comesBack(group.id) ? group.chosen : 0), 0);

// What the Disk space page found last, less what it cleaned since.
function onThePage(machine: string): number | null {
  const { machine: shown, checkedAt, items, picks, run } = useDisk.getState();
  if (machine !== shown || checkedAt === null || Date.now() - checkedAt > KEEP_MS) return null;
  return added(run ? afterCleaning(items, run.results) : items, picks);
}

// One machine's add-up: the terminals there that want it share it, and it stands
// still while none does.
interface Pass {
  since: number;
  wanted: Set<(bytes: number) => void>;
  // Null until it's known where to look.
  left: DiskPlace[] | null;
  picks: DiskPicks;
  items: DiskItem[];
  stop: () => void;
}

const passes = new Map<string, Pass>();

// A ticked simulator takes its pictures along, so they aren't added up.
const mayComeBack = (place: DiskPlace) => !place.forGood || place.id === "simulators";

function begin(machine: string): Pass {
  const pass: Pass = { since: Date.now(), wanted: new Set(), left: null, picks: NO_PICKS, items: [], stop: () => {} };
  passes.set(machine, pass);
  void Promise.all([readPlaces(machine), readPicksOn(machine).catch(() => NO_PICKS)])
    .then(([places, picks]) => {
      Object.assign(pass, { left: places.filter(mayComeBack), picks });
      if (pass.wanted.size > 0) goOn(machine, pass);
    })
    .catch(() => passes.delete(machine));
  return pass;
}

function goOn(machine: string, pass: Pass) {
  const look = (place: DiskPlace) => lookIn(machine, place);
  const found = (place: DiskPlace, look: DiskLook | null) => {
    if (look) pass.items.push(...look.items);
    pass.left = pass.left!.filter((p) => p !== place);
    if (pass.left.length > 0) return;
    const bytes = added(pass.items, pass.picks);
    passes.delete(machine);
    remembered.set(machine, { bytes, at: Date.now() });
    for (const done of pass.wanted) done(bytes);
  };
  pass.stop = measureEach(pass.left ?? [], look, found, 1);
}

/** How much a cleanup of `machine` ("" for this computer) frees that comes back
 *  by itself: what the Disk space page would pick. It reads the whole disk when
 *  nothing has lately, one place at a time. The returned function stops it. */
export function addUpCouldGo(machine: string, done: (bytes: number) => void): () => void {
  const last = remembered.get(machine);
  const known = onThePage(machine) ?? (last && Date.now() - last.at < KEEP_MS ? last.bytes : null);
  if (known !== null) {
    done(known);
    return () => {};
  }
  const going = passes.get(machine);
  const isStale = !!going && going.wanted.size === 0 && Date.now() - going.since > KEEP_MS;
  const pass = going && !isStale ? going : begin(machine);
  pass.wanted.add(done);
  if (pass.wanted.size === 1 && pass.left) goOn(machine, pass);
  return () => {
    pass.wanted.delete(done);
    if (pass.wanted.size === 0) pass.stop();
  };
}
