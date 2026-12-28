import { useContext, useMemo, type ComponentProps, type ComponentType } from "react";
import type { Components, ExtraProps, Options } from "react-markdown";
import { typeInNewTerminal } from "../../sendToNewTab";
import { CalloutHangContext } from "../calloutLooks";
import type { CodeFile } from "../codeBlockInfo";
import { CodeOpenContext, CodePathsContext, CodeRevealContext, CodeRunContext } from "../codeRun";
import { agentGfm, AGENT_PLUGINS } from "../markdownPlugins";
import { MessageMarkdown, markdownComponents } from "../MessageMarkdown";
import { remarkCallouts } from "../remarkCallouts";
import { markedPath, remarkPaths } from "./answerPaths";
import { codeBlockPaths } from "./codeBlockPaths";
import { ConversationCode } from "./ConversationCode";
import { ConversationFollowUp } from "./ConversationFollowUp";
import { ConversationHeading } from "./ConversationHeading";
import { ConversationPathLink } from "./ConversationPathLink";
import { ConversationPicture } from "./ConversationPicture";
import { ConversationTable } from "./ConversationTable";
import { ConversationTableCell } from "./ConversationTableCell";
import { CalloutRoomContext } from "./calloutRoom";
import { ConversationScopeContext, useConversationState } from "./conversationScope";
import { remarkFollowUps } from "./remarkFollowUps";
import { TableContext } from "./tableContext";

type Plugins = Options["remarkPlugins"];

const WORDS: Plugins = [...AGENT_PLUGINS, remarkPaths];
const ANSWER: Plugins = [agentGfm, [remarkCallouts, { labels: true }], remarkPaths];
const ANSWER_WITH_FOLLOW_UPS: Plugins = [...ANSWER!, remarkFollowUps];
const MarkdownLink = markdownComponents.a as ComponentType<ComponentProps<"a"> & ExtraProps>;
const MarkdownItem = markdownComponents.li as ComponentType<ComponentProps<"li"> & ExtraProps>;

const COMPONENTS: Components = {
  ...markdownComponents,
  code: ConversationCode,
  h1: ({ children }) => <ConversationHeading level={1}>{children}</ConversationHeading>,
  h2: ({ children }) => <ConversationHeading level={2}>{children}</ConversationHeading>,
  h3: ({ children }) => <ConversationHeading level={3}>{children}</ConversationHeading>,
  table: ConversationTable,
  th: ({ children, style }) => (
    <ConversationTableCell head style={style}>
      {children}
    </ConversationTableCell>
  ),
  td: ConversationTableCell,
  img: ({ src, alt }) => <ConversationPicture src={typeof src === "string" ? src : undefined} alt={alt} />,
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
  li(props) {
    const text = (props as Record<string, unknown>)["data-follow-up"];
    if (typeof text !== "string") return <MarkdownItem {...props} />;
    return (
      <ConversationFollowUp text={text} node={props.node} className={props.className}>
        {props.children}
      </ConversationFollowUp>
    );
  },
};

// What the agent wrote, as Markdown, with the files it names, in its blocks too,
// opening as they would from the terminal, its shell blocks ready to run in a new one, and the
// files its blocks show opening at their line. An `answer` is the agent's own
// words in the column: a paragraph that opens "Warning:" is a callout there,
// its icon in the margin where there's room. `followUps` offers to ask for each next step the
// words end on.
export function ConversationMarkdown({
  text,
  answer,
  followUps,
}: {
  text: string;
  answer?: boolean;
  followUps?: boolean;
}) {
  const scope = useContext(ConversationScopeContext);
  const projectName = scope?.projectName;
  const openPath = scope?.openPath;
  const revealed = useConversationState((state) => state.revealed);
  const room = useContext(CalloutRoomContext);
  const run = useMemo(
    () => (projectName ? (command: string) => typeInNewTerminal(projectName, command) : null),
    [projectName],
  );
  const open = useMemo(
    () => (openPath ? (file: CodeFile) => openPath({ ...file, bare: false }) : null),
    [openPath],
  );
  const table = useMemo(() => ({ source: text, room: !!answer }), [text, answer]);
  const plugins = answer ? (followUps ? ANSWER_WITH_FOLLOW_UPS : ANSWER) : WORDS;
  return (
    <CodeRunContext.Provider value={run}>
      <CodeOpenContext.Provider value={open}>
        <CodePathsContext.Provider value={openPath ? codeBlockPaths : null}>
          <CodeRevealContext.Provider value={revealed}>
            <CalloutHangContext.Provider value={!!answer && room}>
              <TableContext.Provider value={table}>
                <MessageMarkdown text={text} components={COMPONENTS} remarkPlugins={plugins} />
              </TableContext.Provider>
            </CalloutHangContext.Provider>
          </CodeRevealContext.Provider>
        </CodePathsContext.Provider>
      </CodeOpenContext.Provider>
    </CodeRunContext.Provider>
  );
}
