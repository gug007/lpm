package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.ui.AskRoom
import cx.lpm.mobile.core.ui.LocalAskRoom
import cx.lpm.mobile.core.ui.askRoom
import cx.lpm.mobile.core.ui.providerMeta

/** How much of the chat's height a question takes at most. */
private const val SHARE = 0.8f

/** How much of it the list of agents over a question takes at most. */
private const val TRAY_SHARE = 0.35f

/**
 * What the agent asks, pinned over the composer and out of the list, so its answers are
 * at hand wherever the reader has scrolled to: the question on its terminal, or the one
 * its reply ends on when there are answers to pick from. A long one keeps to part of the
 * screen and scrolls, with the chat still above. A reply's question stays folded once the
 * agent goes from finished to waiting on it, and the next one comes unfolded. Over the chat
 * of an agent it sent off ([away]), only what the terminal asks shows. iOS
 * `ConversationAskDock`, the desktop's ConversationAskDock.
 */
@Composable
internal fun ConversationAskDock(
    state: ConversationUiState,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    question: ClosingQuestion? = rememberClosingQuestion(state),
    away: Boolean = false
) {
    var foldedOn by rememberSaveable { mutableStateOf<String?>(null) }
    val asked = rememberAskedStep(state)
    AskedStepWatch(asked?.id, actions)
    if (!asks(state, question, away)) return
    val waiting = state.agent?.takeIf { state.needsYou }
    val start = state.start?.takeIf { state.items.isNotEmpty() }
    val ask = state.ask?.takeIf { waiting != null }
    val name = providerMeta(waiting?.provider ?: actions.provider).short
    val room = remember { AskRoom() }
    Box(
        modifier
            .fillMaxWidth()
            .askRoom(room, SHARE)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 6.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        CompositionLocalProvider(LocalAskRoom provides room) {
            if (waiting != null && ask != null) {
                ConversationAskCard(waiting, ask, asked, actions, Modifier.readable())
            } else if (waiting != null && question == null) {
                Column(
                    Modifier
                        .readable()
                        .askFrame(),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ConversationAskHeader(
                        agent = name,
                        asking = false,
                        since = waiting.since,
                        onShowTerminal = actions.onShowTerminal
                    )
                    if (state.screen.isNotEmpty()) ConversationScreenTail(state.screen)
                }
            } else if (waiting == null && start != null) {
                ConversationStartAsk(start, actions, Modifier.readable())
            } else if (question != null) {
                key(question.question) {
                    ConversationAskQuestion(
                        agent = name,
                        since = waiting?.since,
                        question = question,
                        screen = state.screen.takeIf { waiting != null },
                        folded = foldedOn == question.question,
                        onFold = { foldedOn = if (it) question.question else null },
                        onSend = actions.onSend,
                        onAnswer = actions.onFocusComposer,
                        onShowTerminal = actions.onShowTerminal,
                        modifier = Modifier.readable()
                    )
                }
            }
        }
    }
}

/**
 * There is something to show here: a question on the agent's terminal, or [question] unless
 * the chat it's in is [away].
 */
internal fun asks(
    state: ConversationUiState,
    question: ClosingQuestion?,
    away: Boolean = false
): Boolean = if (state.agent != null && state.needsYou) {
    state.ask != null || (!state.awaiting && (!away || question == null))
} else {
    (state.start != null && state.items.isNotEmpty()) ||
        (!away && question?.options?.isNotEmpty() == true)
}

/** The list of agents, which scrolls to leave a question under it its room. */
internal fun Modifier.trayRoom(asking: Boolean): Modifier = layout { measurable, constraints ->
    val most = if (asking && constraints.hasBoundedHeight) {
        (constraints.maxHeight * TRAY_SHARE).toInt()
    } else {
        constraints.maxHeight
    }
    val placeable = measurable.measure(constraints.copy(minHeight = 0, maxHeight = most))
    layout(placeable.width, placeable.height) { placeable.place(0, 0) }
}

@Composable
internal fun rememberClosingQuestion(state: ConversationUiState): ClosingQuestion? =
    remember(state.items, state.ahead, state.working, state.sending) { closingQuestion(state) }

/** The question the agent's last reply ends on, once it has finished or waits at its own input. */
internal fun closingQuestion(state: ConversationUiState): ClosingQuestion? {
    if (state.working || state.ahead || state.sending.isNotEmpty()) return null
    val reply = state.items.lastOrNull()?.kind as? ConversationItem.Kind.Text ?: return null
    return ClosingQuestion.of(reply.text)
}
