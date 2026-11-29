// Copies the desktop app's keyboard shortcuts into lib/shortcuts-reference.json
// for /docs/shortcuts, read from desktop/frontend/src itself: the fixed ones
// (builtinShortcuts.ts) and the defaults of the ones Settings lets you change
// (hotkeys.ts), each as macOS, Windows and Linux label it. Rerun after changing
// either file.
//
//   node scripts/import-shortcuts.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../../desktop/frontend/src/", import.meta.url);
const OUT = fileURLToPath(new URL("../lib/shortcuts-reference.json", import.meta.url));
const PLATFORMS = ["macos", "windows", "linux"];

// The app labels every shortcut for the system it loads on, once, so each
// system is read in a process of its own.
async function readOne(platform) {
  // Vite resolves the app's extensionless imports; Node needs the .ts.
  registerHooks({
    resolve(specifier, context, next) {
      const relative = specifier.startsWith("./") || specifier.startsWith("../");
      return next(relative && !/\.[a-z]+$/i.test(specifier) ? `${specifier}.ts` : specifier, context);
    },
  });
  globalThis.window = { __LPM_PLATFORM__: platform };
  const builtin = await import(new URL("builtinShortcuts.ts", SRC).href);
  const hotkeys = await import(new URL("hotkeys.ts", SRC).href);
  const parse = await import(new URL("shortcutParse.ts", SRC).href);
  const entry = ({ id, label, description, keys }) => ({ id, label, description, keys });
  return {
    groups: builtin.builtinShortcutGroups(false).map((group) => ({
      id: group.id,
      title: group.title,
      shortcuts: group.shortcuts.map(entry),
    })),
    changeable: hotkeys.HOTKEYS.map((def) =>
      entry({ ...def, keys: parse.formatShortcut(parse.parseShortcut(def.default)) }),
    ),
  };
}

function readAll() {
  const views = Object.fromEntries(
    PLATFORMS.map((platform) => [
      platform,
      JSON.parse(
        execFileSync(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), platform], {
          encoding: "utf8",
        }),
      ),
    ]),
  );
  const perPlatform = (pick) =>
    Object.fromEntries(PLATFORMS.map((platform) => [platform, pick(views[platform]) ?? null]));
  const mac = views.macos;
  return {
    groups: mac.groups.map((group) => ({
      id: group.id,
      title: group.title,
      shortcuts: group.shortcuts.map(({ id }) => ({
        id,
        ...perPlatform((view) =>
          view.groups.find((g) => g.id === group.id)?.shortcuts.find((s) => s.id === id),
        ),
      })),
    })),
    changeable: mac.changeable.map(({ id }) => ({
      id,
      ...perPlatform((view) => view.changeable.find((s) => s.id === id)),
    })),
  };
}

const platform = process.argv[2];
if (PLATFORMS.includes(platform)) {
  process.stdout.write(JSON.stringify(await readOne(platform)));
} else {
  writeFileSync(OUT, `${JSON.stringify(readAll(), null, 2)}\n`);
  console.log(`Wrote ${OUT}`);
}
