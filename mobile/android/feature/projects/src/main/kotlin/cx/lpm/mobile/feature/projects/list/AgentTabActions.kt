package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.agents.AgentProblemStore
import cx.lpm.mobile.core.data.conversation.StopAgentStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.canSwitchTabAccounts
import cx.lpm.mobile.core.data.terminals.cancelContinue
import cx.lpm.mobile.core.data.terminals.continueAtReset
import cx.lpm.mobile.core.data.terminals.continueWithModel
import cx.lpm.mobile.core.data.terminals.limitStop
import cx.lpm.mobile.core.data.terminals.switchTerminalAccount
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.TerminalInfo

/** What the agent rows of the live Mac's projects do with their tabs, from the list. */
@Immutable
class AgentTabActions(
    val rename: (TerminalInfo, name: String) -> Unit = { _, _ -> },
    val stop: (TerminalInfo) -> Unit = {},
    /** Reads what a stopped agent said went wrong, while its row is on screen. */
    val readProblem: suspend (project: String, terminal: String, since: Long) -> Unit =
        { _, _, _ -> },
    val tryAgain: (ProjectAgentRow, project: String, terminal: String) -> Unit = { _, _, _ -> },
    val continueAtReset: (TerminalInfo) -> Unit = {},
    val cancelContinue: (LimitStop.Continues) -> Unit = {},
    val continueWithModel: (TerminalInfo) -> Unit = {},
    val switchAccount: (TerminalInfo, LimitStop.Offer) -> Unit = { _, _ -> }
) {
    companion object {
        fun of(session: MacSession): AgentTabActions {
            val terminals: TerminalsStore = session.store()
            val problems: AgentProblemStore = session.store()
            val stops: StopAgentStore = session.store()
            return AgentTabActions(
                rename = { tab, name -> terminals.renameTerminal(tab.project, tab.id, name) },
                stop = { tab -> stops.stop(tab.id, tab.project, claudeChat = false) {} },
                readProblem = problems::read,
                tryAgain = problems::tryAgain,
                continueAtReset = terminals::continueAtReset,
                cancelContinue = terminals::cancelContinue,
                continueWithModel = terminals::continueWithModel,
                switchAccount = { tab, offer ->
                    terminals.switchTerminalAccount(tab, offer.account, offer.label)
                }
            )
        }
    }
}

/** What the problems under the rows need of the live Mac's stores. */
internal fun problemInputs(session: MacSession): ProblemInputs {
    val terminals: TerminalsStore = session.store()
    val problems: AgentProblemStore = session.store()
    return ProblemInputs(problems.state.value, problems.canTryAgain) { tab ->
        val stop = terminals.limitStop(terminals.state.value, tab)
        val moves = terminals.canSwitchTabAccounts && tab.canSwitchAccount
        if (moves) stop else stop?.copy(offer = null)
    }
}
