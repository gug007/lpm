import YAML from "yaml";
import {
  PeerInvoke,
  ReadConfig,
  ReadGlobalConfig,
  ReadRepoConfig,
  SaveConfig,
  SaveGlobalConfig,
  SaveRepoConfig,
} from "../bridge/commands";
import { peerSlugOf } from "./peer/markers";
import { yamlText } from "./yamlText";

const queues = new Map<string, Promise<unknown>>();
const GLOBAL_QUEUE_KEY = "__global__";

export function queueWrite<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  queues.set(key, next);
  return next;
}

export interface ConfigLayer {
  read: () => Promise<string>;
  save: (content: string) => Promise<unknown>;
  queueKey: string;
}

export function projectLayer(projectName: string): ConfigLayer {
  return {
    read: () => ReadConfig(projectName),
    save: (content) => SaveConfig(projectName, content),
    queueKey: projectName,
  };
}

// Repo layer (`<root>/.lpm.yml`) is unavailable for SSH/rootless projects —
// the backend errors instead of returning empty. Treat that as "not in this
// layer" so callers can fall through to the next layer cleanly.
export function repoLayer(projectName: string): ConfigLayer {
  return {
    read: async () => {
      try {
        return await ReadRepoConfig(projectName);
      } catch {
        return "";
      }
    },
    save: (content) => SaveRepoConfig(projectName, content),
    queueKey: projectName,
  };
}

export const globalLayer: ConfigLayer = {
  read: () => ReadGlobalConfig(),
  save: (content) => SaveGlobalConfig(content),
  queueKey: GLOBAL_QUEUE_KEY,
};

const peerGlobalLayers = new Map<string, ConfigLayer>();

// An older host refuses its global config to a paired Mac; say what fixes it.
function explainRefusal(err: unknown): never {
  if (String(err).includes("not permitted")) {
    throw new Error("Update lpm on that machine to change its global config from here");
  }
  throw err;
}

// A machine's global config: this Mac's (null), or a connected one's.
export function globalLayerOf(slug: string | null): ConfigLayer {
  if (!slug) return globalLayer;
  let layer = peerGlobalLayers.get(slug);
  if (!layer) {
    layer = {
      read: () => PeerInvoke(slug, "read_global_config", {}),
      save: (content) => PeerInvoke(slug, "save_global_config", { content }).catch(explainRefusal),
      queueKey: `${GLOBAL_QUEUE_KEY}:${slug}`,
    };
    peerGlobalLayers.set(slug, layer);
  }
  return layer;
}

// The global config a project's layers end in: that of the machine it is on.
export function projectGlobalLayer(projectName: string): ConfigLayer {
  return globalLayerOf(peerSlugOf(projectName));
}

// For editors that save a whole file, so their saves queue with the edits.
export async function saveLayer(layer: ConfigLayer, content: string): Promise<void> {
  await queueWrite(layer.queueKey, () => layer.save(content));
}

type Doc = ReturnType<typeof YAML.parseDocument>;

function parseLayer(content: string): Doc {
  const doc = YAML.parseDocument(content || "{}");
  // What is added to an empty `{}` would be written inside its braces.
  if (YAML.isMap(doc.contents) && !doc.contents.items.length) doc.contents.flow = false;
  return doc;
}

function editLayer(layer: ConfigLayer, mutate: (doc: Doc) => void) {
  return queueWrite(layer.queueKey, async () => {
    const content = await layer.read();
    const doc = parseLayer(content);
    mutate(doc);
    await layer.save(yamlText(doc, content));
  });
}

export function editProjectDoc(projectName: string, mutate: (doc: Doc) => void) {
  return editLayer(projectLayer(projectName), mutate);
}

export function editRepoDoc(projectName: string, mutate: (doc: Doc) => void) {
  return editLayer(repoLayer(projectName), mutate);
}

export function editGlobalDoc(mutate: (doc: Doc) => void) {
  return editLayer(globalLayer, mutate);
}

export function editProjectGlobalDoc(projectName: string, mutate: (doc: Doc) => void) {
  return editLayer(projectGlobalLayer(projectName), mutate);
}

/** One file an edit changed: its text before, and as it reads since. */
export interface LayerEdit {
  layer: ConfigLayer;
  before: string;
  after: string;
}

async function walkLayers(
  layers: readonly ConfigLayer[],
  attempt: (doc: Doc) => boolean,
  stopOnFirst: boolean,
  edits?: LayerEdit[],
): Promise<boolean> {
  let any = false;
  for (const layer of layers) {
    const changed = await queueWrite(layer.queueKey, async () => {
      const content = await layer.read();
      const doc = parseLayer(content);
      if (!attempt(doc)) return false;
      await layer.save(yamlText(doc, content));
      edits?.push({ layer, before: content, after: await layer.read() });
      return true;
    });
    if (changed) {
      any = true;
      if (stopOnFirst) return true;
    }
  }
  return any;
}

// Edits the entry where it actually lives, so a repo or global definition
// gets updated in place rather than shadowed by an unintended project entry.
// What it wrote is added to `edits`.
export function editFirstLayer(
  layers: readonly ConfigLayer[],
  attempt: (doc: Doc) => boolean,
  edits?: LayerEdit[],
): Promise<boolean> {
  return walkLayers(layers, attempt, true, edits);
}

// For cross-layer fixups (e.g. stripping a stale reference that may live
// in any layer), not for entries with a single home.
export async function editAllLayers(
  layers: readonly ConfigLayer[],
  attempt: (doc: Doc) => boolean,
  edits?: LayerEdit[],
): Promise<void> {
  await walkLayers(layers, attempt, false, edits);
}

/** Puts back what each edit changed: the file's own text, or, once something
 *  else was written there since, only what `restore` copies from that text. */
export async function revertEdits(edits: readonly LayerEdit[], restore: (doc: Doc, before: Doc) => void): Promise<void> {
  for (const { layer, before, after } of edits) {
    await queueWrite(layer.queueKey, async () => {
      const content = await layer.read();
      if (content === after) return layer.save(before);
      const doc = parseLayer(content);
      restore(doc, parseLayer(before));
      return layer.save(yamlText(doc, content, before));
    });
  }
}
