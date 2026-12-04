package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.core.ui.providerMeta

/** A refusal the agent waits to hear more about. */
private val saysNo = Regex("^(?:no|deny)\\b", RegexOption.IGNORE_CASE)

/**
 * The question a waiting agent asks, with the [step] it waits on shown whole — its
 * command, or the diff of its edit — so approving it is approving what it does: the
 * desktop's ConversationAsk. Saying no focuses the composer, for what to do instead.
 */
@Composable
internal fun ConversationAskCard(
    agent: ProjectAgentRow,
    ask: AgentAsk,
    step: ConversationItem?,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val tool = step?.tool
    if (step != null) LaunchedEffect(step.id, tool?.state) { actions.onLoadDetail(step) }
    val name = providerMeta(agent.provider).short
    val title = ConversationAsk.title(name, tool)
    val loaded = (step?.let(actions.detail) as? ConversationDetail.Parts)?.parts.orEmpty()
    val parts = loaded.filterNot { title != null && it.label == "File" }
    val ext = remember(tool?.path) { extension(tool?.path.orEmpty()) }
    AgentAskCard(
        ask = ask,
        onPick = { option ->
            actions.onPick(option)
            if (!option.typed && saysNo.containsMatchIn(option.label)) actions.onFocusComposer()
        },
        onOpen = actions.onShowTerminal,
        modifier = modifier,
        header = {
            ConversationAskHeader(
                agent = name,
                asking = true,
                since = agent.since,
                onShowTerminal = actions.onShowTerminal
            )
        },
        title = title,
        counts = ConversationAsk.counts(loaded),
        clampDetails = false,
        step = if (parts.isEmpty()) {
            null
        } else {
            {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    parts.forEach { ConversationPartView(it, ext) }
                }
            }
        }
    )
}
