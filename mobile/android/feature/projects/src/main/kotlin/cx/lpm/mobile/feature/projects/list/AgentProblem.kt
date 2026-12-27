package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.agents.AgentProblemsState
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.TerminalInfo

/** What stands under an agent stopped on a problem: what it says went wrong, and the ways on. */
@Immutable
data class AgentProblem(
    val tab: TerminalInfo?,
    /** Null when it doesn't say, or until it's read. */
    val text: String?,
    /** The agent still runs in its tab, and the Mac takes a reply for it. */
    val tellable: Boolean,
    /** Told to try again, and it hasn't gone on yet. */
    val trying: Boolean = false,
    /** Why the last try didn't reach it. */
    val error: String? = null,
    /** Its plan's limit, with the ways on from it that this Mac offers. */
    val stop: LimitStop? = null
)

/** What the problems under a project's rows are built from. */
@Immutable
data class ProblemInputs(
    val state: AgentProblemsState = AgentProblemsState(),
    val canTryAgain: Boolean = false,
    /** The stop a tab's limit bar shows, without an account it can't move to. */
    val stop: (TerminalInfo) -> LimitStop? = { null }
)

/** The terminal of an agent stopped on a problem nobody has opened yet. */
internal val ProjectAgentRow.stoppedTerminal: String?
    get() = terminalId?.takeIf { state == AgentState.Error && !seen }

/** The problem of each stopped agent among these rows, by status key. */
internal fun List<ProjectAgentRow>.problems(
    tabs: List<TerminalInfo>,
    inputs: ProblemInputs
): Map<String, AgentProblem> = mapNotNull { row ->
    val terminal = row.stoppedTerminal ?: return@mapNotNull null
    val tab = tabs.firstOrNull { it.id == terminal }
    row.id to AgentProblem(
        tab = tab,
        text = inputs.state.text(terminal, row.since ?: 0) ?: row.limit?.headline,
        tellable = tab?.agentRunning == true && inputs.canTryAgain,
        trying = terminal in inputs.state.trying,
        error = inputs.state.errors[terminal],
        stop = tab?.takeIf { row.limit != null }?.let(inputs.stop)
    )
}.toMap()
