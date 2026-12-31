package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.AskListRoom
import cx.lpm.mobile.core.ui.ask
import cx.lpm.mobile.core.ui.providerMeta

/**
 * Answering a waiting agent's question from its row, in the projects list and
 * among its project's tabs: the
 * question each row asks once the Mac has read one ([asks], by status key), asking for
 * it while the row is on screen ([follow]), a pick from its options, with the own choice
 * written and not added yet, an answer written in one of its text boxes ([write]), or a
 * move to another of a form's questions ([form]).
 */
class DeckAsking(
    val asks: Map<String, AgentAsk>,
    val follow: suspend (row: ProjectAgentRow, terminal: String) -> Unit,
    val pick: (AgentDialogRead, AgentDialogOption, adding: AskWords?) -> Unit,
    val write: (AgentDialogRead, AgentDialogOption, text: String, approve: Boolean) -> Unit =
        { _, _, _, _ -> },
    val form: (AgentDialogRead, AgentFormAction) -> Unit = { _, _ -> }
)

/**
 * Under a waiting agent's row, the question it waits on, once the Mac has read one off
 * its terminal, to answer from here. It asks again as the wait starts over. A form an MCP
 * server opened is answered in the tab.
 */
@Composable
internal fun WaitingAgentCard(
    row: ProjectAgentRow,
    terminal: String,
    asking: DeckAsking,
    onOpen: () -> Unit,
    /** The card's distance from the row's sides. */
    sides: Dp
) {
    LaunchedEffect(row.id, row.since) { asking.follow(row, terminal) }
    val ask = asking.asks[row.id]?.takeIf { it.read.dialog?.mcpForm == null } ?: return
    AskListRoom {
        AgentAskCard(
            ask = ask,
            onPick = { option, adding -> asking.pick(ask.read, option, adding) },
            onOpen = onOpen,
            agent = providerMeta(row.provider).short,
            modifier = Modifier.padding(start = sides, end = sides, bottom = 10.dp),
            onWrite = { option, text, approve -> asking.write(ask.read, option, text, approve) },
            onForm = { asking.form(ask.read, it) }
        )
    }
}

/** The questions the waiting agents among these rows ask, by status key. */
internal fun List<ProjectAgentRow>.asks(
    dialogs: AgentDialogState,
    input: Boolean,
    form: Boolean
): Map<String, AgentAsk> = mapNotNull { row ->
    row.waitingTerminal
        ?.let { dialogs.ask(it, row.id) }
        ?.let { row.id to it.copy(input = input, form = form) }
}.toMap()

/** The terminal of an agent waiting on the user, which may show a question to answer. */
internal val ProjectAgentRow.waitingTerminal: String?
    get() = terminalId?.takeIf { state == AgentState.NeedsYou }
