package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.feature.terminal.R

private val CardShape = RoundedCornerShape(12.dp)

/** Where the card has room for each agent's kind, step and tokens. */
private val WIDE = 560.dp

/**
 * The agents Claude sent off, on a card over the composer while any is out: main's line
 * on top, as the terminal lists it, with how many work and are back at its end, then a
 * line each, like the agents' card. A line opens that agent's own chat, main's goes
 * back, and the card folds to one line (iOS `ConversationTray`).
 */
@Composable
internal fun ConversationTray(
    agents: List<TrayAgent>,
    open: String?,
    folded: Boolean,
    /**
     * What main, Claude itself, is at: "Waiting on 3 agents". Null where the chat's own
     * line over the list says it.
     */
    mainStep: String?,
    onOpen: (String) -> Unit,
    /** Back to main's chat. */
    onMain: () -> Unit,
    onFold: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val label = stringResource(R.string.conversation_agents_list)
    val tally = trayTally(agents)
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        BoxWithConstraints(
            Modifier
                .widthIn(max = 680.dp)
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
        ) {
            val wide = maxWidth >= WIDE
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(CardShape)
                    .background(LpmTheme.colors.label.copy(alpha = 0.05f), CardShape)
                    .padding(vertical = 3.dp)
                    .semantics { contentDescription = label }
            ) {
                if (folded) {
                    ConversationTrayFolded(
                        agents = agents,
                        open = agents.firstOrNull { it.id == open },
                        tally = tally,
                        onUnfold = { onFold(false) }
                    )
                } else {
                    ConversationTrayMain(
                        step = mainStep,
                        tally = tally,
                        since = ConversationAgentsTray.since(agents),
                        current = open == null,
                        wide = wide,
                        onMain = onMain,
                        onFold = { onFold(true) }
                    )
                    TrayLines(agents, open, wide, onOpen)
                }
            }
        }
    }
}

@Composable
private fun TrayLines(
    agents: List<TrayAgent>,
    open: String?,
    wide: Boolean,
    onOpen: (String) -> Unit
) {
    var all by remember { mutableStateOf(false) }
    val shown = ConversationAgentsTray.shown(agents, open, all)
    val hidden = agents.filter { agent -> shown.none { it.id == agent.id } }
    val tokens = agents.any { it.tool.agent?.tokens != null }
    val shared = ConversationAgentsTray.sharedKind(agents)
    for (agent in shown) {
        ConversationTrayLine(
            agent = agent,
            current = agent.id == open,
            wide = wide,
            shared = shared,
            tokens = tokens,
            onClick = { onOpen(agent.id) }
        )
    }
    if (hidden.isNotEmpty()) {
        val words = if (hidden.all { it.state == TrayAgent.State.Back }) {
            R.plurals.conversation_agents_more_back
        } else {
            R.plurals.conversation_agents_more
        }
        Text(
            pluralStringResource(words, hidden.size, hidden.size),
            Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button) { all = true }
                .heightIn(min = 28.dp)
                .padding(start = 32.dp, end = 12.dp, top = 6.dp),
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.tint
        )
    }
}
