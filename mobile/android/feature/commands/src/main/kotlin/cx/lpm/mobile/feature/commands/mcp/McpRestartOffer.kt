package cx.lpm.mobile.feature.commands.mcp

import android.content.res.Resources
import cx.lpm.mobile.core.data.commands.McpRunningAgent
import cx.lpm.mobile.feature.commands.R

/** What the agents running a server need before a change to it reaches them, and the button for it. */
data class McpRestartOffer(val text: String, val label: String)

/**
 * The offer to restart [agents], null with none running; [uses] is whether they have the
 * server afterwards (iOS `McpRestartOffer`, the desktop's mcpRestart.ts).
 */
internal fun Resources.restartOffer(
    agents: List<McpRunningAgent>,
    uses: Boolean
): McpRestartOffer? {
    val first = agents.firstOrNull() ?: return null
    val busy = agents.count { it.midTurn }
    if (agents.size == 1) {
        val who = agentLabel(first.agent)
        val until = if (uses) R.string.mcp_restart_uses_one else R.string.mcp_restart_runs_one
        val wait = if (busy == 0) null else getString(R.string.mcp_restart_wait_one)
        return McpRestartOffer(
            text = listOfNotNull(getString(until, who), wait).joinToString(" "),
            label = getString(R.string.mcp_restart_label, who)
        )
    }
    val who = getQuantityString(R.plurals.mcp_restart_agents, agents.size, agents.size)
    val until = if (uses) R.string.mcp_restart_uses_many else R.string.mcp_restart_runs_many
    val wait = when (busy) {
        0 -> null
        agents.size -> getString(R.string.mcp_restart_wait_all)
        else -> getQuantityString(R.plurals.mcp_restart_wait_some, busy, busy)
    }
    return McpRestartOffer(
        text = listOfNotNull(getString(until, who), wait).joinToString(" "),
        label = getString(R.string.mcp_restart_label, who)
    )
}
