package cx.lpm.mobile.core.model

/** An agent the chat title switches to: a row under a project, on a tab that can be opened. */
data class SwitchableAgent(
    val project: String,
    val projectLabel: String,
    val terminalId: String,
    val row: ProjectAgentRow
) {
    /**
     * The project, then how long the agent has been at it, as its row in the list
     * reads: what a paused one waits on, or when a limit resets, instead.
     */
    fun detail(now: Long): String {
        val reading = row.pause?.let { "${AgentPause.LABEL} · ${it.shellsLabel}" }
            ?: row.limit?.words(now.toDouble())
            ?: row.elapsed(now)
        return listOfNotNull(projectLabel, reading).joinToString(" · ")
    }

    fun isOn(project: String, terminalId: String): Boolean =
        this.project == project && this.terminalId == terminalId
}

/**
 * The title's menu lists agents by what they need from you: waiting on you first,
 * then a problem, work going on, and what's finished.
 */
data class AgentSwitchGroup(val title: String, val agents: List<SwitchableAgent>)

/** A project's agent rows, as the projects list has them, for the switcher. */
data class SwitchListed(val project: String, val label: String, val rows: List<ProjectAgentRow>)

private val switchOrder = listOf(AgentState.NeedsYou, AgentState.Error, AgentState.Working)

fun agentSwitchGroups(projects: List<SwitchListed>): List<AgentSwitchGroup> {
    val agents = projects.flatMap { listed ->
        listed.rows.mapNotNull { row ->
            row.terminalId?.let { SwitchableAgent(listed.project, listed.label, it, row) }
        }
    }
    val groups = switchOrder.mapNotNull { state ->
        agents.filter { it.row.state == state }
            .takeIf { it.isNotEmpty() }
            ?.let { AgentSwitchGroup(state.label, it) }
    }
    val rest = agents.filter { it.row.state !in switchOrder }
    return if (rest.isEmpty()) groups else groups + AgentSwitchGroup(AgentState.Done.label, rest)
}

/**
 * The agent [offset] places after the one on [terminalId] in the menu's order, going
 * round at the ends; from a tab the menu doesn't list, the first or the last.
 */
fun stepAgent(
    groups: List<AgentSwitchGroup>,
    project: String,
    terminalId: String,
    offset: Int
): SwitchableAgent? {
    val agents = groups.flatMap { it.agents }
    if (agents.isEmpty()) return null
    val index = agents.indexOfFirst { it.isOn(project, terminalId) }
    if (index < 0) return if (offset > 0) agents.first() else agents.last()
    val next = agents[Math.floorMod(index + offset, agents.size)]
    return next.takeUnless { it.isOn(project, terminalId) }
}
