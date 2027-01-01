import type { Options } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { allowCallouts } from "./remarkCallouts";

/** GitHub allows inline HTML (centred blocks, sized images, <br>, <details>):
 *  the raw pass parses it and the sanitizer keeps GitHub's own allow-list, so it
 *  renders the way it does there without running its scripts. GitHub's alerts
 *  (`> [!NOTE]`) come through it as callouts. */
export const GITHUB_HTML: NonNullable<Options["rehypePlugins"]> = [
  rehypeRaw,
  [rehypeSanitize, allowCallouts(defaultSchema)],
];
