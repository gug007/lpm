package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** One line of what Claude Code's /status says; [label] is empty for a line of its own. */
data class AgentStatusRow(val label: String, val value: String)

/** What Claude Code's /status panel says, in its groups (`agentStatus`, iOS `AgentStatusGroup`). */
data class AgentStatusGroup(val title: String? = null, val rows: List<AgentStatusRow>) {
    companion object {
        fun parse(o: JsonObject): AgentStatusGroup = AgentStatusGroup(
            title = o.string("title"),
            rows = o.list("rows") {
                AgentStatusRow(it.string("label").orEmpty(), it.string("value").orEmpty())
            }
        )

        /** The groups as plain text, to copy. */
        fun text(groups: List<AgentStatusGroup>): String = groups.joinToString("\n\n") { group ->
            val rows = group.rows.map {
                if (it.label.isEmpty()) it.value else "${it.label}: ${it.value}"
            }
            (listOfNotNull(group.title) + rows).joinToString("\n")
        }
    }
}

sealed interface AgentStatusReply {
    data class Read(val groups: List<AgentStatusGroup>) : AgentStatusReply
    data class Failed(val error: String) : AgentStatusReply
}
