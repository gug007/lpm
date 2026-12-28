package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.PinnableMessage

/**
 * One row of an agent's conversation. [live] while the agent is at work or waiting: a
 * call without its result is going on now. [readMark] goes on a reply's line.
 */
@Composable
internal fun ConversationRowView(
    row: ConversationRow,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    next: Boolean = false,
    stoppedAfter: Int? = null,
    preview: String? = null,
    meter: ConversationMeterState? = null,
    readMark: SessionReadMark? = null
) {
    when (row) {
        is ConversationRow.Steps -> ConversationStepsRow(
            row,
            live,
            actions,
            modifier,
            preview
        )

        is ConversationRow.Agent -> ConversationAgentCard(row, live, actions, modifier)

        is ConversationRow.Agents -> ConversationAgentsCard(row.agents, live, actions, modifier)

        is ConversationRow.Plan -> ConversationPlanCard(row.todos, modifier)

        is ConversationRow.Proposal -> ConversationProposalCard(row, live, actions, modifier)

        is ConversationRow.Work -> ConversationWorkRow(row.id, row.work, live, actions, modifier)

        is ConversationRow.Day -> ConversationDayDivider(row.day, modifier)

        is ConversationRow.Gap -> ConversationGapDivider(row.label, modifier)

        is ConversationRow.Fork -> ConversationForkRule(
            row.mark,
            onOpen = row.mark.tab?.let { tab -> actions.onOpenTab?.let { open -> { open(tab) } } },
            modifier = modifier
        )

        is ConversationRow.Videos -> AgentVideosView(row.place, actions, modifier)

        is ConversationRow.TurnEnd -> ConversationTurnEndView(
            row.end,
            actions,
            modifier,
            held = live
        )

        is ConversationRow.Stopped -> ConversationNoticeView(
            row.item.kind as Kind.Notice,
            stoppedAfter,
            next,
            actions,
            modifier,
            recap = row.recap
        )

        is ConversationRow.Reply -> ReplyRow(row, live, actions, modifier, readMark)

        is ConversationRow.Entry -> when (val kind = row.item.kind) {
            is Kind.Prompt -> {
                val toggle = rememberReaderToggle()
                ConversationPrompt(
                    text = kind.text,
                    modifier = modifier,
                    images = kind.images,
                    at = row.item.at,
                    origin = row.item.origin,
                    attached = PromptImages(row.item.id, actions),
                    links = remember(actions, row.item.id) { actions.promptLinks(row.item.id) },
                    cut = actions.cut(row.item),
                    onCompose = { actions.onEditPrompt(it, row.item.id, kind.images) },
                    onRewind = actions.onRewind?.let { rewind -> { rewind(row.item) } },
                    onFork = actions.onFork?.let { fork -> { fork(row.item.id) } },
                    onCollapse = LocalOpenedRows.current?.let { rows ->
                        {
                            toggle(opens = false)
                            rows.clear()
                        }
                    },
                    pin = remember(row.item) { PinnableMessage.of(row.item) }
                )
            }

            is Kind.Text -> ConversationAnswer(
                text = kind.text,
                links = actions.links,
                onOpenPath = actions.onOpenPath,
                onCompose = actions.onCompose,
                modifier = modifier,
                media = ConversationMedia.placed(listOf(row.item)),
                actions = actions,
                at = row.item.id,
                onRunCommand = actions.onRunCommand,
                pin = remember(row.item) { PinnableMessage.of(row.item) }
            )

            is Kind.Notice -> ConversationNoticeView(
                kind,
                stoppedAfter,
                next,
                actions,
                modifier,
                meter,
                resumed = row.item.resumed,
                at = row.item.at
            )

            is Kind.Tool -> ConversationStepsCard(
                ConversationRow.Steps(listOf(ConversationStep.Call(row.item, kind.tool))),
                live,
                actions,
                modifier,
                preview
            )

            is Kind.Teammate -> ConversationTeammates(kind.messages, row.item.at, modifier)
        }
    }
}

/** A turn's reply, whose changed files stay open by its row as a work row's steps do. */
@Composable
private fun ReplyRow(
    row: ConversationRow.Reply,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    readMark: SessionReadMark? = null
) {
    val (filesOpen, toggleFiles) = rememberOpenedRow(row.id)
    ConversationAnswer(
        text = row.text,
        links = actions.links,
        onOpenPath = actions.onOpenPath,
        onCompose = actions.onCompose,
        modifier = modifier,
        media = ConversationMedia.placed(row.lead + row.item),
        actions = actions,
        reply = true,
        at = row.item.id,
        onRunCommand = actions.onRunCommand,
        reading = actions.reading?.invoke(row.id, row.text),
        meta = row.meta,
        filesOpen = filesOpen,
        onFiles = toggleFiles,
        undoHeld = live,
        readMark = readMark,
        pin = remember(row.item, row.lead) { PinnableMessage.of(row.item, row.lead) }
    )
}
