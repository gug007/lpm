package cx.lpm.mobile.core.model

/**
 * What removing a copy would stop: agents at work or waiting in it, and running services,
 * in the words of the desktop's delete dialog (copyActivity.ts).
 */
data class CopyActivity(val agents: List<Agent>, val services: List<String>) {
    data class Agent(val name: String, val asking: Boolean, val minutes: Int)

    /** "Claude Code has worked here for 3 min. Removing stops it." */
    val text: String
        get() = listOfNotNull(
            agentsText.takeIf { agents.isNotEmpty() },
            servicesText.takeIf { services.isNotEmpty() },
            "Removing stops ${if (agents.size + services.size == 1) "it" else "them"}."
        ).joinToString(" ")

    /** The label on a copy's row where several are removed. */
    val label: String?
        get() = when {
            agents.isEmpty() -> null
            agents.any { !it.asking } -> "agent working"
            else -> "agent needs you"
        }

    private val agentsText: String
        get() {
            val agent = agents.singleOrNull()
                ?: return "${agents.size} agents are at work here: ${joinedNames(
                    agents.map(::each)
                )}."
            val time = MacKeepAwake.span(agent.minutes)
            return when {
                agent.asking && agent.minutes > 0 ->
                    "${agent.name} has waited $time for your answer here."

                agent.asking -> "${agent.name} is waiting for your answer here."

                agent.minutes > 0 -> "${agent.name} has worked here for $time."

                else -> "${agent.name} is working here."
            }
        }

    private val servicesText: String
        get() {
            val too = if (agents.isEmpty()) "" else " too"
            val names = joinedNames(services)
            return if (services.size == 1) {
                "Its service $names is running$too."
            } else {
                "Its services $names are running$too."
            }
        }

    companion object {
        /** Null when nothing goes on in [copy]. [now] in millis. */
        fun of(copy: Project, now: Long): CopyActivity? {
            val agents = projectAgentRows(copy, now, tabTitles = emptyMap())
                .filter { row -> (row.shared + row.state).any { it.isBusy } }
                .map { row ->
                    Agent(
                        name = row.provider,
                        asking = row.state == AgentState.NeedsYou,
                        minutes = (maxOf(0, now - (row.since ?: now)) / MINUTE_MS).toInt()
                    )
                }
            val live = copy.liveServiceNames
            val services = copy.services.map { it.name }.filter { it in live }
            return CopyActivity(agents, services)
                .takeIf { agents.isNotEmpty() || services.isNotEmpty() }
        }

        private const val MINUTE_MS = 60_000L
    }
}

private fun each(agent: CopyActivity.Agent): String = when {
    agent.asking -> "${agent.name} waiting for your answer"
    agent.minutes > 0 -> "${agent.name} for ${MacKeepAwake.span(agent.minutes)}"
    else -> agent.name
}
