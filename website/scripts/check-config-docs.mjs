import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

// Fails the build when the app accepts a config key the docs don't mention,
// read from the schema the app's own editor validates with. An action's inputs
// and an automation's (`jobs`) own keys have no reference on the site, so they
// aren't checked.
//
//   node scripts/check-config-docs.mjs

const websiteUrl = new URL("../", import.meta.url);
const schemaUrl = new URL(
  "../desktop/frontend/src/schemas/project-config.schema.json",
  websiteUrl,
);
const schema = JSON.parse(readFileSync(schemaUrl, "utf8"));

const CONFIG = "components/config/";
const ACTION_DOCS = [
  "action-fields-data.tsx",
  "more-action-fields-data.tsx",
  "sections/actions-section.tsx",
  "sections/zones-section.tsx",
];
const SERVICE_DOCS = ["service-fields-data.tsx"];
const ZONE_DOCS = ["sections/zones-section.tsx", "zone-examples.ts"];
const PROJECT_DOCS = [
  "project-fields-data.tsx",
  "examples.ts",
  "sections/project-section.tsx",
  "sections/layers-section.tsx",
  "sections/templates-section.tsx",
  "sections/terminals-section.tsx",
  ...ZONE_DOCS,
];

// Keys nobody types: lpm writes them when it makes a duplicate or worktree, or
// when you move a project along the board. An alias is covered by its key.
const WRITTEN_BY_LPM = [
  "parent_name",
  "worktree",
  "worktree_branch",
  "work_status",
  "copyScripts",
];
const ALIASES = ["depends_on"];

const propertiesOf = (definition) =>
  definition.properties ??
  definition.oneOf.find((option) => option.properties).properties;

const { service, serviceReady, action, zone } = schema.definitions;

const SCOPES = [
  { name: "service", definition: service, docs: SERVICE_DOCS, skip: ALIASES },
  { name: "service ready", definition: serviceReady, docs: SERVICE_DOCS },
  { name: "action", definition: action, docs: ACTION_DOCS },
  { name: "zone", definition: zone, docs: ZONE_DOCS },
  { name: "project", definition: schema, docs: PROJECT_DOCS, skip: WRITTEN_BY_LPM },
];

// A key is documented as a row of a field table, as inline code, or in a YAML
// example.
const mentions = (text, key) =>
  new RegExp(
    `name: "${key}"|<code[^>]*>\\s*${key}(?::[^<]*)?\\s*</code>|^\\s*(?:- )?${key}:(?: |$)`,
    "m",
  ).test(text);

const missing = SCOPES.flatMap(({ name, definition, docs, skip = [] }) => {
  const text = docs
    .map((file) => readFileSync(new URL(CONFIG + file, websiteUrl), "utf8"))
    .join("\n");
  return Object.keys(propertiesOf(definition))
    .filter((key) => !skip.includes(key) && !mentions(text, key))
    .map((key) => `  ${name}: ${key} (add it to ${CONFIG}${docs[0]})`);
});

if (missing.length > 0) {
  console.error(
    `The app accepts config keys the docs don't mention:\n${missing.join("\n")}\n` +
      `They come from ${relative(process.cwd(), fileURLToPath(schemaUrl))}.`,
  );
  process.exit(1);
}
console.log("Config docs: every key the app accepts is documented.");
