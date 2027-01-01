import YAML from "yaml";
import { actionLayers, findActionNode, hasActionBody } from "./actionConfig";
import { leafKey, parentPath } from "./actionIds";
import { collapseMenu } from "./actionsStructural";
import { editFirstLayer, type LayerEdit, revertEdits } from "./yamlQueue";
import { restoreEntry, restorePair } from "./yamlRestore";

type Doc = ReturnType<typeof YAML.parseDocument>;

const optionsOf = (doc: Doc, menu: string): YAML.YAMLMap | null => {
  const at = findActionNode(doc, menu);
  const entry = at?.map.get(at.key, true);
  const options = YAML.isMap(entry) ? entry.get("actions", true) : null;
  return YAML.isMap(options) ? options : null;
};

/** Takes one option (`tests:watch`) out of a button's menu. A button left with
 *  no options is a plain one again, or goes when it has no command of its own.
 *  Returns what puts it all back. */
export async function deleteOption(projectName: string, path: string, repoWaits = false): Promise<() => Promise<void>> {
  const menu = parentPath(path);
  if (!menu) throw new Error(`${path} isn't in a menu`);
  const key = leafKey(path);
  const edits: LayerEdit[] = [];
  const found = await editFirstLayer(
    actionLayers(projectName, repoWaits),
    (doc) => {
      const at = findActionNode(doc, path);
      if (!at || !hasActionBody(at.map.get(at.key, true))) return false;
      at.map.delete(at.key);
      collapseMenu(doc, menu);
      return true;
    },
    edits,
  );
  if (!found) throw new Error("It's no longer in this project's config.");
  return () =>
    revertEdits(edits, (doc, before) => {
      const had = optionsOf(before, menu);
      const has = optionsOf(doc, menu);
      if (had && has) return restorePair(has, had, key);
      const top = menu.split(":")[0];
      const at = findActionNode(doc, menu);
      const entry = at?.map.get(at.key, true);
      if (had && YAML.isMap(entry)) return void entry.set("actions", had);
      const section = findActionNode(before, top)?.section;
      if (section) restoreEntry(doc, before, section, top);
    });
}
