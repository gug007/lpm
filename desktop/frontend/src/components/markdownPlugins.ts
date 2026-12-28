import type { Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkCallouts } from "./remarkCallouts";

type Plugins = NonNullable<Options["remarkPlugins"]>;

/** For what an agent wrote: a "~" is a range there ("5~10 min and 20~30 MB"),
 *  and only "~~" crosses words out. */
export const agentGfm: Plugins[number] = [remarkGfm, { singleTilde: false }];

export const AGENT_PLUGINS: Plugins = [agentGfm, remarkCallouts];

/** For notes and files, by GitHub's own rules. */
export const WRITTEN_PLUGINS: Plugins = [remarkGfm, remarkCallouts];
