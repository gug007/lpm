import { useContext, useMemo, type ComponentProps, type ComponentType } from "react";
import type { Components, ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { typeInNewTerminal } from "../../sendToNewTab";
import { CodeRunContext } from "../codeRun";
import { MessageMarkdown, markdownComponents } from "../MessageMarkdown";
import { markedPath, remarkPaths } from "./answerPaths";
import { ConversationCode } from "./ConversationCode";
import { ConversationPathLink } from "./ConversationPathLink";
import { ConversationScopeContext } from "./conversationScope";

const REMARK_PLUGINS = [remarkGfm, remarkPaths];
const MarkdownLink = markdownComponents.a as ComponentType<ComponentProps<"a"> & ExtraProps>;

const COMPONENTS: Components = {
  ...markdownComponents,
  code: ConversationCode,
  a(props) {
    const path = markedPath(props);
    if (!path) return <MarkdownLink {...props} />;
    return <ConversationPathLink path={path}>{props.children}</ConversationPathLink>;
  },
  span({ node: _node, ...props }) {
    const path = markedPath(props);
    if (!path) return <span {...props} />;
    return <ConversationPathLink path={path}>{props.children}</ConversationPathLink>;
  },
};

// What the agent wrote, as Markdown, with the files it names opening as they
// would from the terminal, and its shell blocks ready to run in a new one.
export function ConversationMarkdown({ text }: { text: string }) {
  const projectName = useContext(ConversationScopeContext)?.projectName;
  const run = useMemo(
    () => (projectName ? (command: string) => typeInNewTerminal(projectName, command) : null),
    [projectName],
  );
  return (
    <CodeRunContext.Provider value={run}>
      <MessageMarkdown text={text} components={COMPONENTS} remarkPlugins={REMARK_PLUGINS} />
    </CodeRunContext.Provider>
  );
}
