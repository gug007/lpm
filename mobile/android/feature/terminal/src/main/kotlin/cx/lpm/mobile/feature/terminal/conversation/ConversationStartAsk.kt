package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.providerMeta

/**
 * What the agent asks before it starts, such as whether to trust the folder, in a chat
 * with nothing in it yet, or whether to copy over a session another account started,
 * under one a tab moved to that account resumes: it comes before the hooks that would
 * report the agent waiting (iOS `ConversationScreenAsk`, the desktop's ConversationStart).
 */
@Composable
internal fun ConversationStartAsk(
    ask: AgentAsk,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val name = providerMeta(actions.provider).short
    AgentAskCard(
        ask = ask,
        onPick = actions.onPick,
        onOpen = actions.onShowTerminal,
        agent = name,
        modifier = modifier,
        onWrite = actions.onWrite,
        onForm = actions.onForm,
        end = {
            ConversationAskEnd(
                place = ask.read.dialog?.place,
                since = null,
                onShowTerminal = actions.onShowTerminal
            )
        },
        file = { path, opens, wraps -> ConversationAskFile(path, opens, wraps, actions, { 0 }) }
    )
}
