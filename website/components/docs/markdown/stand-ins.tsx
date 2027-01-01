import Image from "next/image";
import Link from "next/link";
import { Icon } from "lucide-react";
import { Fragment, type JSXElementConstructor, type ReactNode } from "react";
import { AgentTranscript } from "@/components/config/ai/agent-transcript";
import {
  AGENT_DIFF,
  AGENT_FILE,
  AGENT_SUMMARY,
} from "@/components/config/ai/agent-transcript-data";
import { CONFIG_PATHS, ConfigPaths } from "@/components/config/ai/config-paths";
import { PromptExampleCard } from "@/components/config/ai/prompt-example-card";
import { Callout } from "@/components/config/callout";
import { CodeBlock, Comment } from "@/components/config/code-block";
import { ConfigShowcase } from "@/components/config/config-showcase";
import { CONFIG_EXAMPLE, CONFIG_FILENAME } from "@/components/config/config-showcase-data";
import { ConfigPlayground } from "@/components/config/playground";
import { FieldType } from "@/components/config/field-type";
import { STACK_LINKS, StackPills } from "@/components/config/stack-pills";
import { CopyButton } from "@/components/copy-button";
import { HeroDownload } from "@/components/home/hero-download";
import { LatestRelease } from "@/components/latest-release";
import { ShortcutLabel } from "@/components/shortcut-label";
import { YouTubeVideo } from "@/components/youtube-video";
import { DESKTOP_SYSTEMS } from "@/lib/downloads";
import { DOWNLOAD_PATH } from "@/lib/links";
import { pcShortcut } from "@/lib/shortcuts";
import { youtubeLesson, youtubeWatchUrl } from "@/lib/youtube-lessons";
import { EventRows } from "../event-rows";
import { GuideKey } from "../guide-key";
import { DocsPageActions } from "../page-actions/docs-page-actions";
import { ShortcutsTable } from "../shortcuts-table";
import { ShortcutsMarkdown } from "./shortcuts-markdown";

type StandIn = (props: Record<string, unknown>) => ReactNode;

const standIn = <P,>(
  component: JSXElementConstructor<P>,
  render: (props: P) => ReactNode,
): [unknown, StandIn] => [component, render as StandIn];

function keys(mac: string): ReactNode {
  const windows = pcShortcut(mac);
  const linux = pcShortcut(mac, true);
  if (windows === mac) return <kbd>{mac}</kbd>;
  return (
    <>
      <kbd>{mac}</kbd> (
      {windows === linux ? (
        <>
          <kbd>{windows}</kbd> on Windows and Linux
        </>
      ) : (
        <>
          <kbd>{windows}</kbd> on Windows, <kbd>{linux}</kbd> on Linux
        </>
      )}
      )
    </>
  );
}

const download = (
  <p>
    <a href={DOWNLOAD_PATH}>Download lpm</a> for {DESKTOP_SYSTEMS}.
  </p>
);

const imageSrc = (src: unknown): string | undefined => {
  if (typeof src === "string") return src;
  const image = src as { src?: string; default?: { src: string } } | null;
  return image?.default?.src ?? image?.src;
};

// What the Markdown shows in place of a component it can't render: every
// client component the docs use, and the few server components whose layout
// reads better another way in Markdown.
export const STAND_INS = new Map<unknown, StandIn>([
  standIn(Link, ({ href, children }) => (
    <a href={typeof href === "string" ? href : `${href.pathname ?? ""}${href.hash ?? ""}`}>
      {children}
    </a>
  )),
  // eslint-disable-next-line @next/next/no-img-element
  standIn(Image, ({ src, alt }) => <img src={imageSrc(src)} alt={alt} />),
  standIn(CodeBlock, ({ filename, children }) => (
    <pre data-filename={filename}>{children}</pre>
  )),
  standIn(Comment, ({ children }) => children),
  standIn(ConfigPlayground, (props) => {
    const { filename, initial } = props ?? {};
    if (initial === undefined) {
      throw new Error("A docs ConfigPlayground without `initial` has no YAML for the Markdown");
    }
    return <pre data-filename={filename ?? "example.yml"}>{initial}</pre>;
  }),
  standIn(ConfigShowcase, () => <pre data-filename={CONFIG_FILENAME}>{CONFIG_EXAMPLE}</pre>),
  standIn(PromptExampleCard, ({ prompt, lands }) => (
    <li>
      &ldquo;{prompt}&rdquo; — {lands}
    </li>
  )),
  standIn(YouTubeVideo, ({ lesson }) => {
    const { id, name } = youtubeLesson(lesson);
    return (
      <p>
        Video: <a href={youtubeWatchUrl(id)}>{name}</a>
      </p>
    );
  }),
  standIn(FieldType, ({ type, values }) =>
    values ? (
      values.map(({ value, isDefault, described }, i) => (
        <Fragment key={value}>
          {i > 0 && ", "}
          {described ? value : <code>{value}</code>}
          {isDefault && " (default)"}
        </Fragment>
      ))
    ) : (
      <code>{type}</code>
    ),
  ),
  standIn(EventRows, ({ rows }) => (
    <table>
      <thead>
        <tr>
          <th>Event</th>
          <th>--on</th>
          <th>When</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, value, about }) => (
          <tr key={value}>
            <td>{name}</td>
            <td>
              <code>{value}</code>
            </td>
            <td>{about}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )),
  standIn(StackPills, () => (
    <p>
      {STACK_LINKS.map(({ href, label }, i) => (
        <Fragment key={href}>
          {i > 0 && " · "}
          <a href={href}>{label}</a>
        </Fragment>
      ))}
    </p>
  )),
  standIn(HeroDownload, () => download),
  standIn(LatestRelease, () => download),
  standIn(ShortcutsTable, () => <ShortcutsMarkdown />),
  standIn(ShortcutLabel, ({ mac }) => keys(mac)),
  standIn(GuideKey, ({ mac }) => keys(mac)),
  standIn(DocsPageActions, () => null),
  standIn(CopyButton, () => null),
  standIn(Icon, () => null),
  standIn(Callout, ({ title, children }) => (
    <blockquote>
      <p>
        <strong>{title}</strong>
      </p>
      {children}
    </blockquote>
  )),
  standIn(AgentTranscript, () => (
    <figure>
      <p>
        <em>{AGENT_SUMMARY}</em>
      </p>
      <pre data-filename={AGENT_FILE} data-language="diff">
        {AGENT_DIFF.map(({ text, added }) => `${added ? "+" : " "}${text}\n`).join("")}
      </pre>
    </figure>
  )),
  standIn(ConfigPaths, () => (
    <ul>
      {CONFIG_PATHS.map(({ href, title, body, recommended }) => (
        <li key={href}>
          <a href={href}>{title}</a>
          {recommended && " (recommended)"}: {body}
        </li>
      ))}
    </ul>
  )),
]);
