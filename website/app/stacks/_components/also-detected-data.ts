import type { StackGroup } from "@/lib/stacks";

// Each tool in brackets is one that lpm detects without a page here. The section
// shows the sentence, and the search finds the tools in it. `words` are what
// people type that isn't in the name.
const LINES: { text: string; group?: StackGroup; words: string }[] = [
  {
    text: "JavaScript: [Gatsby], [Docusaurus], [Eleventy], [VitePress], [SolidStart], [TanStack Start], [Qwik], [Ember], [Vue CLI], [Parcel] and [webpack] dev servers.",
    group: "JavaScript and TypeScript",
    words: "javascript typescript",
  },
  {
    text: "Node backends: [Fastify], [Koa], [Hono], [Hapi], [Elysia], [Apollo], [Strapi], [AdonisJS], [Directus], [KeystoneJS], [Sails] and [Feathers].",
    group: "JavaScript and TypeScript",
    words: "javascript typescript node",
  },
  {
    text: "[Electron] apps, and [Deno] through `deno task dev`.",
    group: "JavaScript and TypeScript",
    words: "javascript typescript",
  },
  { text: "Python: [Gradio] apps and [MkDocs] sites.", group: "Python", words: "python" },
  {
    text: "Ruby: [Hanami], [Jekyll], and [Sinatra] or any [Rack] app with a `config.ru`.",
    group: "Ruby and PHP",
    words: "ruby",
  },
  {
    text: "Java: [Quarkus] and [Micronaut], through Maven or Gradle.",
    group: "Java, .NET and Elixir",
    words: "java kotlin maven gradle",
  },
  { text: "Swift: [Vapor], through `swift run`.", words: "swift" },
  {
    text: "Anything else with a `dev`, `serve`, `run` or `start` target in a [`Makefile`] or [`justfile`].",
    words: "make just",
  },
];

export const ALSO_DETECTED_LINES = LINES.map(({ text }) => text.replace(/[[\]]/g, ""));

type AlsoDetectedTool = { name: string; group?: StackGroup; search: string };

export const ALSO_DETECTED_TOOLS: AlsoDetectedTool[] = LINES.flatMap(({ text, group, words }) =>
  Array.from(text.matchAll(/\[`?([^\]`]+)`?\]/g), ([, name]) => ({
    name,
    group,
    search: `${name} ${words}`,
  })),
);
