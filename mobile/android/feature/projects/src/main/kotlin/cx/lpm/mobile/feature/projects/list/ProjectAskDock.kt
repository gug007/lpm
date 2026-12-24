package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk
import kotlin.math.max
import kotlin.math.min

/**
 * An agent in the projects list that waits on you, in a tab that opens from here: the
 * desktop's `SidebarAsk` (sidebarAskDock.ts).
 */
@Immutable
data class ProjectAsk(
    val id: String,
    /** The list's row for it: its own, or the header it is folded away under. */
    val row: String,
    val project: Project,
    /** The machine the project lives on, when it isn't the live Mac. */
    val machine: String?,
    val agent: ProjectAgentRow,
    val terminal: String,
    /** The live Mac reads what it asks. */
    val readable: Boolean = false,
    /** What it asks, once the Mac has read it. */
    val ask: AgentAsk? = null
)

/** The agents waiting among [agents], the rows of a project's deck in the list's row [key]. */
internal fun waitingAsks(
    key: String,
    project: Project,
    machine: String?,
    agents: List<ProjectAgentRow>,
    asks: Map<String, AgentAsk>?
): List<ProjectAsk> = agents.mapNotNull { agent ->
    val terminal = agent.terminalId?.takeIf { agent.state == AgentState.NeedsYou && !agent.seen }
        ?: return@mapNotNull null
    val id = "$key/${agent.id}"
    ProjectAsk(
        id = id,
        row = id,
        project = project,
        machine = machine,
        agent = agent,
        terminal = terminal,
        readable = asks != null,
        ask = asks?.get(agent.id)?.takeIf { it.read.dialog?.mcpForm == null }
    )
}

internal enum class ListEnd { Above, Below }

/** The asks past each end of the list, by id. */
@Immutable
internal data class AsksOutOfView(
    val above: Set<String> = emptySet(),
    val below: Set<String> = emptySet()
) {
    operator fun get(end: ListEnd): Set<String> = if (end == ListEnd.Above) above else below

    /**
     * As [held] has the [known] asks. The keyboard covers half the list, which moves no
     * question: one being answered in its dock stays there, and one being answered in
     * its row gets no dock.
     */
    fun holding(held: AsksOutOfView, known: Set<String>) =
        AsksOutOfView(held.above + (above - known), held.below + (below - known))
}

/** What waits at one end of the list. */
@Immutable
internal data class AskDock(
    val end: ListEnd,
    val ask: ProjectAsk,
    /** Where [ask] comes among the asks past this end. */
    val index: Int,
    val count: Int,
    /** Whether it shows the question whole, or says who asks in one line. */
    val open: Boolean,
    /** The ask after this one, back to the first past the last. */
    val next: String
)

/**
 * The docks for the asks past each end, the longest wait first. One end opens at a time:
 * the one holding [current], else the one with the longest wait.
 */
internal fun askDocks(
    asks: List<ProjectAsk>,
    out: AsksOutOfView,
    current: String?,
    folded: Boolean
): List<AskDock> {
    val past = asks.filter { it.id in out.above || it.id in out.below }
        .sortedBy { it.agent.since ?: Long.MAX_VALUE }
    val shown = past.firstOrNull { it.id == current } ?: past.firstOrNull()
    return ListEnd.entries.mapNotNull { end ->
        val here = past.filter { it.id in out[end] }
        if (here.isEmpty()) return@mapNotNull null
        val index = max(here.indexOf(shown), 0)
        AskDock(
            end = end,
            ask = here[index],
            index = index,
            count = here.size,
            open = !folded && here[index] == shown,
            next = here[(index + 1) % here.size].id
        )
    }
}

/**
 * The most a dock takes of a list [height] dp tall: some rows still show beside it, but
 * in a short one, as with the keyboard up, the answers come first.
 */
internal fun askDockMost(height: Float): Float = max(height * 0.66f, min(height - 72f, 320f))
