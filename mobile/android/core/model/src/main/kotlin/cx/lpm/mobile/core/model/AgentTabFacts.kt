package cx.lpm.mobile.core.model

/** The word on a finished agent that will start again by itself. */
const val AGENT_SCHEDULED = "Scheduled"

/** What a project's tabs, once they have loaded, say of the agents on them, by terminal id. */
data class AgentTabFacts(
    /** Which fork of its conversation each forked session is. */
    val forks: Map<String, Int> = emptyMap(),
    /** The plan's limit each stopped agent ran into. */
    val limits: Map<String, AgentLimit> = emptyMap()
) {
    companion object {
        val None = AgentTabFacts()
    }
}

/**
 * These rows with what is known of their tabs beside the agents' statuses: which fork
 * of a conversation each is, which of the finished ones will start again by
 * themselves, and which of the stopped ones only ran out of their plan. The
 * desktop's withTabFacts (sidebarAgents.ts).
 */
fun List<ProjectAgentRow>.withTabFacts(
    scheduled: List<String>,
    facts: AgentTabFacts = AgentTabFacts.None
): List<ProjectAgentRow> {
    if (scheduled.isEmpty() && facts == AgentTabFacts.None) return this
    return map { row ->
        val terminal = row.terminalId ?: return@map row
        row.copy(
            fork = facts.forks[terminal],
            scheduled = row.state == AgentState.Done && terminal in scheduled,
            limit = facts.limits[terminal].takeIf { row.state == AgentState.Error }
        )
    }
}

private val forkSuffix = Regex(" · fork( \\d+)?$")

/**
 * A forked session's name without the " · fork 2" it ends in, for where the fork's
 * mark stands in front of it.
 */
fun withoutForkSuffix(label: String): String = label.replace(forkSuffix, "")

/** The name behind its fork mark, or on its own without one. */
val ProjectAgentRow.name: String get() = if (fork == null) title else withoutForkSuffix(title)

/** The tab's label behind its fork mark, or on its own without one. */
val TerminalInfo.name: String get() = if (fork == null) label else withoutForkSuffix(label)

/** What the end of its row says, spoken. */
fun ProjectAgentRow.reading(now: Long): String? {
    limit?.let { return it.words(now.toDouble()) }
    val word = pause?.shellsLabel ?: AGENT_SCHEDULED.takeIf { scheduled }
    return listOfNotNull(word, elapsed(now)).joinToString(", ").ifEmpty { null }
}
