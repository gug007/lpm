import YAML from "yaml";
import { editAllLayers, projectLayer, repoLayer } from "./yamlQueue";
import type { ProfileInfo } from "./types";

const nameOf = (item: unknown) => String(YAML.isScalar(item) ? item.value : item);

/** The profiles a service is in. */
export const profilesWith = (profiles: readonly ProfileInfo[], service: string): string[] =>
  profiles.filter((p) => p.services.includes(service)).map((p) => p.name);

/** The profiles as they'd be with `service` in the `picked` ones and no other.
 *  `was` is its saved name, whose place it keeps. */
export function withServiceIn(
  profiles: readonly ProfileInfo[],
  service: string,
  picked: readonly string[],
  was: string | undefined,
): ProfileInfo[] {
  return profiles.map((p) => {
    if (!picked.includes(p.name)) return { ...p, services: p.services.filter((s) => s !== was) };
    if (was && p.services.includes(was)) return { ...p, services: p.services.map((s) => (s === was ? service : s)) };
    return { ...p, services: [...p.services, service] };
  });
}

const has = (doc: unknown, section: string, name: string): boolean => {
  const map = YAML.isDocument(doc) ? doc.get(section, true) : null;
  return YAML.isMap(map) && map.has(name);
};

/** The profiles in a shared file that can't take `service` there, as only this
 *  computer has it, each as it would be with it. */
function profilesToBringUp(mine: unknown, shared: unknown, service: string, picked: readonly string[]) {
  if (!YAML.isDocument(shared) || !has(mine, "services", service) || has(shared, "services", service)) return [];
  return picked.flatMap((name) => {
    if (has(mine, "profiles", name)) return [];
    const list = shared.getIn(["profiles", name], true);
    if (!YAML.isSeq(list)) return [];
    const services = list.items.map(nameOf);
    return services.includes(service) ? [] : [{ name, services: [...services, service] }];
  });
}

/** Puts a service in the `picked` profiles and takes it out of the others, each
 *  in the file it's in force from, or in the project's own file when the shared
 *  one doesn't have the service. */
export async function setServiceProfiles(projectName: string, service: string, picked: readonly string[]) {
  const seen = new Set<string>();
  const own = projectLayer(projectName);
  const repo = repoLayer(projectName);
  const shared = YAML.parseDocument(await repo.read());
  let first = true;
  await editAllLayers([own, repo], (doc) => {
    let changed = false;
    if (first) {
      first = false;
      for (const { name, services } of profilesToBringUp(doc, shared, service, picked)) {
        doc.setIn(["profiles", name], doc.createNode(services, { flow: true }));
        changed = true;
      }
    }
    const profiles = doc.get("profiles", true);
    if (!YAML.isMap(profiles)) return changed;
    for (const { key, value } of profiles.items) {
      const name = nameOf(key);
      if (seen.has(name)) continue;
      seen.add(name);
      if (!YAML.isSeq(value)) continue;
      const at = value.items.findIndex((item) => nameOf(item) === service);
      if (picked.includes(name) === at >= 0) continue;
      if (at >= 0) value.delete(at);
      else value.add(service);
      changed = true;
    }
    return changed;
  });
}
