import Link from "next/link";
import { CODE, LINK, P } from "@/components/prose";
import { withCode } from "@/components/with-code";
import { docsPath } from "@/lib/docs-pages";
import { PROCFILE_PATH } from "@/lib/links";
import { ALSO_DETECTED_ID } from "./also-detected-id";

const MORE = [
  "JavaScript: Gatsby, Docusaurus, Eleventy, VitePress, SolidStart, TanStack Start, Qwik, Ember, Vue CLI, Parcel and webpack dev servers.",
  "Node backends: Fastify, Koa, Hono, Hapi, Elysia, Apollo, Strapi, AdonisJS, Directus, KeystoneJS, Sails and Feathers.",
  "Electron apps, and Deno through `deno task dev`.",
  "Python: Gradio apps and MkDocs sites.",
  "Ruby: Hanami, Jekyll, and Sinatra or any Rack app with a `config.ru`.",
  "Java: Quarkus and Micronaut, through Maven or Gradle.",
  "Swift: Vapor, through `swift run`.",
  "Anything else with a `dev`, `serve`, `run` or `start` target in a `Makefile` or `justfile`.",
];

export function AlsoDetected() {
  return (
    <section
      id={ALSO_DETECTED_ID}
      className="border-t border-gray-200 py-16 sm:py-20 dark:border-gray-800"
    >
      <div className="mx-auto max-w-3xl px-6">
        <h2 className="text-balance text-2xl font-bold tracking-tight">
          Also detected
        </h2>
        <p className={`mt-3 ${P}`}>
          These get a service too, without a page of their own. A{" "}
          <Link href={PROCFILE_PATH} className={LINK}>
            Procfile
          </Link>{" "}
          beats them all, since it says what the app runs. Every rule is in{" "}
          <Link href={docsPath("detection")} className={LINK}>
            the detection docs
          </Link>
          .
        </p>
        <ul className="mt-6 space-y-2.5">
          {MORE.map((line) => (
            <li
              key={line}
              className="flex gap-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400"
            >
              <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gray-400 dark:bg-gray-500" />
              <span>
                {withCode(line, CODE)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
