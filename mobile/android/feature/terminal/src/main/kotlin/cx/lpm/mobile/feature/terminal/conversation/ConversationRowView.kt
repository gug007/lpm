package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.feature.terminal.R

/**
 * One row of an agent's conversation. [live] while the agent is at work or waiting: a
 * call without its result is going on now.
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
    meter: ConversationMeterState? = null
) {
    when (row) {
        is ConversationRow.Steps -> ConversationStepsCard(row, live, actions, modifier, preview)

        is ConversationRow.Agent -> ConversationAgentCard(row, live, actions, modifier)

        is ConversationRow.Agents -> ConversationAgentsCard(row.agents, live, actions, modifier)

        is ConversationRow.Plan -> ConversationPlanCard(row.todos, modifier)

        is ConversationRow.Work -> ConversationWorkRow(row, live, actions, modifier)

        is ConversationRow.Day -> ConversationDayDivider(row.day, modifier)

        is ConversationRow.Gap -> ConversationGapDivider(row.label, modifier)

        is ConversationRow.TurnEnd -> ConversationTurnEndView(row.end, actions, modifier)

        is ConversationRow.Reply -> ConversationAnswer(
            text = row.text,
            links = actions.links,
            onOpenPath = actions.onOpenPath,
            onCompose = actions.onCompose,
            modifier = modifier,
            media = ConversationMedia.placed(row.lead + row.item),
            actions = actions,
            reply = true,
            onFork = actions.onFork,
            onForkCopy = actions.onForkCopy,
            onRunCommand = actions.onRunCommand,
            reading = actions.reading?.invoke(row.id, row.text),
            meta = row.meta
        )

        is ConversationRow.Entry -> when (val kind = row.item.kind) {
            is Kind.Prompt -> ConversationPrompt(
                text = kind.text,
                modifier = modifier,
                images = kind.images,
                at = row.item.at,
                attached = PromptImages(row.item.id, actions),
                onCompose = actions.onCompose,
                onRewind = actions.onRewind?.let { rewind -> { rewind(row.item) } }
            )

            is Kind.Text -> ConversationAnswer(
                text = kind.text,
                links = actions.links,
                onOpenPath = actions.onOpenPath,
                onCompose = actions.onCompose,
                modifier = modifier,
                media = ConversationMedia.placed(listOf(row.item)),
                actions = actions,
                onFork = actions.onFork,
                onForkCopy = actions.onForkCopy,
                onRunCommand = actions.onRunCommand
            )

            is Kind.Notice -> ConversationNoticeView(
                kind,
                stoppedAfter,
                next,
                actions,
                modifier,
                meter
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

/**
 * A prompt sent from here that the transcript doesn't have yet; [queued] while the
 * agent is at work, which takes it when it gets to it.
 */
@Composable
internal fun ConversationPendingPrompt(
    text: String,
    queued: Boolean,
    modifier: Modifier = Modifier
) {
    Column(
        modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        horizontalAlignment = Alignment.End
    ) {
        ConversationPrompt(text, modifier = Modifier.alpha(0.6f))
        Text(
            text = stringResource(
                if (queued) R.string.conversation_queued else R.string.conversation_sending
            ),
            modifier = Modifier.padding(end = 6.dp),
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
