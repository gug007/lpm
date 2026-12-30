package cx.lpm.mobile.feature.commands.mcp

import android.content.res.Resources
import cx.lpm.mobile.core.data.commands.McpOutcome
import cx.lpm.mobile.core.data.commands.McpRunningAgent
import cx.lpm.mobile.core.data.commands.McpServersStore
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.commands.McpToastAction
import cx.lpm.mobile.core.data.commands.restart
import cx.lpm.mobile.core.data.commands.runningAgents
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpServerForm
import cx.lpm.mobile.core.model.McpServerInput
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.feature.commands.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Says what a change to one of [project]'s servers did, in the reader's language
 * ([words]), and when agents run that the change reaches, offers to restart them (iOS
 * `McpServersStore.flip`, `saySaved` and `sayRemoved`).
 */
internal class McpChanges(
    private val store: McpServersStore,
    private val project: String,
    private val words: Resources
) {
    /**
     * Switches [row], or with [agent] only that agent's, then says what it did. An agent the
     * row's switch leaves on in every project gets a button that turns it off too, run in
     * [scope]. [before]: the agents the last switch left waiting for a restart.
     */
    suspend fun flip(
        row: McpServerRow,
        on: Boolean,
        agent: McpAgent?,
        scope: CoroutineScope,
        before: List<McpRunningAgent> = emptyList()
    ) {
        val outcome = store.setOn(project, row, on, agent)
        if (outcome is McpOutcome.Failed) {
            store.show(outcome.error, failed = true)
            return
        }
        val now = store.state.value.lists[project]?.servers?.firstOrNull { it.key == row.key }
            ?: row
        val said = words.switched(now, on, agent)
        val reach = now.switchReaches(agent)
        val reached = before + store.runningAgents(project, reach.agents, reach.everywhere)
        val turnOff = said.turnOff?.let { label ->
            McpToastAction(label) {
                scope.launch { flip(now, on = false, said.still, scope, before = reached) }
            }
        }
        say(said.text, said.detail, reached, uses = on, more = turnOff)
    }

    /** What saving [input] did, over [had] when it was already there. */
    fun saved(input: McpServerInput, had: McpServerForm?) {
        val agents = McpAgent.entries.filter { it in input.agents || it in had?.agents.orEmpty() }
        val everywhere = input.group == McpGroup.Global || had?.group == McpGroup.Global
        say(
            words.getString(R.string.mcp_saved, input.name),
            agents = store.runningAgents(project, agents, everywhere),
            uses = true
        )
    }

    fun removed(row: McpServerRow) {
        val everywhere = row.group == McpGroup.Global
        say(
            words.getString(R.string.mcp_removed, row.name),
            agents = store.runningAgents(project, row.agents.map { it.agent }, everywhere),
            uses = false
        )
    }

    /** [uses]: whether [agents] have the server afterwards. */
    private fun say(
        text: String,
        detail: String? = null,
        agents: List<McpRunningAgent>,
        uses: Boolean,
        more: McpToastAction? = null
    ) {
        val offer = words.restartOffer(agents, uses)
        val restart = offer?.let { o -> store.restart(agents)?.let { McpToastAction(o.label, it) } }
        store.show(
            McpToast(
                text = text,
                detail = listOfNotNull(detail, offer?.text).joinToString(" ").ifEmpty { null },
                actions = listOfNotNull(restart, more)
            )
        )
    }
}
