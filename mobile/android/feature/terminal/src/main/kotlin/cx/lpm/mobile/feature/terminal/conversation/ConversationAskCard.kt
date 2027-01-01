package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.refuses
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.AgentAskMcpForm
import cx.lpm.mobile.core.ui.AskCardStep
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.core.ui.providerMeta

/**
 * The question a waiting agent asks, with the step it waits on ([asked]) shown whole — its
 * command, or the diff of its edit — so approving it is approving what it does: the
 * desktop's ConversationAsk. Saying no focuses the composer, for what to do instead, as
 * do "Chat about this" and ending a form of several questions, by its Submit or by
 * cancelling it. A text box's answer is written in the composer, which takes the focus.
 */
@Composable
internal fun ConversationAskCard(
    agent: ProjectAgentRow,
    ask: AgentAsk,
    asked: ConversationItem?,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val name = providerMeta(agent.provider).short
    val form = ask.read.dialog?.mcpForm
    val end = @Composable {
        ConversationAskEnd(ask.read.dialog?.place, agent.since, actions.onShowTerminal)
    }
    if (form != null) {
        AgentAskMcpForm(
            ask = ask,
            form = form,
            onAct = actions.onMcpForm,
            end = end,
            modifier = modifier
        )
        return
    }
    val tool = asked?.tool
    if (asked != null) LaunchedEffect(asked.id, tool?.state) { actions.onLoadDetail(asked) }
    val title = ConversationAsk.title(name, tool)
    val loaded = (asked?.let(actions.detail) as? ConversationDetail.Parts)?.parts.orEmpty()
    val parts = loaded.withIndex().filterNot { title != null && it.value.label == "File" }
    val isCommand = { part: ConversationPart ->
        tool?.what == "run" && part.style == ConversationPart.Style.Code
    }
    val ext = remember(tool?.path) { extension(tool?.path.orEmpty()) }
    AgentAskCard(
        ask = ask,
        onPick = { option, adding ->
            actions.onPick(option, adding)
            val dialog = ask.read.dialog
            if (dialog != null && !option.typed && dialog.ends(option) &&
                (dialog.tabs != null || option.refuses)
            ) {
                actions.onFocusComposer()
            }
        },
        onOpen = actions.onShowTerminal,
        agent = name,
        modifier = modifier,
        onWrite = { option, text, approve ->
            actions.onWrite(option, text, approve)
            val dialog = ask.read.dialog
            if (dialog?.tabs != null && dialog.ends(option)) actions.onFocusComposer()
        },
        onChat = actions.onFocusComposer,
        onAnswerInComposer = actions.onAnswerInComposer?.let { inComposer ->
            { option -> inComposer(option).also { if (it) actions.onFocusComposer() } }
        },
        onForm = { action ->
            actions.onForm(action)
            if (action == AgentFormAction.Cancel) actions.onFocusComposer()
        },
        end = end,
        step = AskCardStep(
            title = title,
            path = tool?.path?.takeIf { title != null && it.isNotEmpty() },
            content = if (asked == null || parts.isEmpty()) {
                null
            } else {
                {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        parts.forEach { (index, part) ->
                            ConversationPartView(
                                part,
                                ext,
                                rest = actions.rest(asked, index),
                                titled = title != null && parts.size == 1,
                                command = isCommand(part)
                            )
                        }
                    }
                }
            },
            counts = ConversationAsk.counts(loaded),
            folded = parts.sumOf { foldedAway(it.value) },
            wraps = remember(loaded) { loaded.any(ConversationPart::offersWrap) },
            command = parts.firstOrNull { isCommand(it.value) }?.value?.text
        ),
        file = { path, opens, wraps ->
            ConversationAskFile(path, opens, wraps, actions, { loaded.changedLine })
        }
    )
}
