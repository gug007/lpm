package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentToneText
import cx.lpm.mobile.core.ui.providerMeta

/**
 * How the turn stands, at the end of the list: at work, or waiting on an answer — with
 * the question to answer here when the Mac can read it, the one the agent's last reply
 * asks ([question]) when it waits at its own input, and how the [screen] ends when
 * neither.
 */
@Composable
internal fun ConversationStatus(
    agent: ProjectAgentRow,
    ask: AgentAsk?,
    step: ConversationItem?,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    activity: WorkingActivity? = null,
    tokens: Long? = null,
    screen: List<String> = emptyList(),
    question: ClosingQuestion? = null
) {
    when (agent.state) {
        AgentState.Working -> Working(agent, activity, tokens, modifier)

        AgentState.NeedsYou -> if (ask != null) {
            ConversationAskCard(agent, ask, step, actions, modifier)
        } else if (question != null) {
            ConversationAskQuestion(
                agent = providerMeta(agent.provider).short,
                since = agent.since,
                question = question,
                screen = screen,
                onSend = actions.onSend,
                onAnswer = actions.onFocusComposer,
                onShowTerminal = actions.onShowTerminal,
                modifier = modifier
            )
        } else {
            Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ConversationAskHeader(
                    agent = providerMeta(agent.provider).short,
                    asking = false,
                    since = agent.since,
                    onShowTerminal = actions.onShowTerminal
                )
                if (screen.isNotEmpty()) ConversationScreenTail(screen)
            }
        }

        AgentState.Error, AgentState.Done, AgentState.Idle -> Unit
    }
}

@Composable
private fun Working(
    agent: ProjectAgentRow,
    activity: WorkingActivity?,
    tokens: Long?,
    modifier: Modifier = Modifier
) {
    val pause = agent.pause
    if (pause == null) {
        ConversationWorkingLine(agent, activity, modifier, tokens)
        return
    }
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationWorkingMark(agent.provider, breathing = false)
        AgentToneText(
            text = "${AgentPause.LABEL} · ${pause.shellsLabel}",
            state = agent.state,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            paused = true
        )
    }
}
