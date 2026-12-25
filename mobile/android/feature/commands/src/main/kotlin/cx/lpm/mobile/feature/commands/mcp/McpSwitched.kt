package cx.lpm.mobile.feature.commands.mcp

import android.content.res.Resources
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.feature.commands.R

/** What flipping a server's switch did (iOS `McpSwitched`, the desktop's mcpText.ts). */
data class McpSwitched(
    val text: String,
    val detail: String? = null,
    /** An agent that still runs it in every project, and the button that turns it off too. */
    val still: McpAgent? = null,
    val turnOff: String? = null
)

/**
 * What to say once [row], as it is afterwards, is switched [on] or off; [agent] when only
 * its own switch was flipped, from the row's menu.
 */
internal fun Resources.switched(row: McpServerRow, on: Boolean, agent: McpAgent?): McpSwitched {
    val label = { a: McpAgent ->
        getString(if (a == McpAgent.Claude) R.string.mcp_agent_claude else R.string.mcp_agent_codex)
    }
    if (agent != null) {
        val id = if (on) R.string.mcp_on_agent_toast else R.string.mcp_off_agent_toast
        return McpSwitched(getString(id, row.name, label(agent)))
    }
    val still = row.everywhereAgents.firstOrNull { it.on }?.agent
    if (on || still == null) {
        val id = when {
            on && row.everywhere -> R.string.mcp_on_everywhere_toast
            row.everywhere -> R.string.mcp_off_everywhere_toast
            on -> R.string.mcp_on_here_toast
            else -> R.string.mcp_off_here_toast
        }
        return McpSwitched(getString(id, row.name))
    }
    val here = row.agents.filter { !it.everywhere }.map { label(it.agent) }
    return McpSwitched(
        text = getString(R.string.mcp_off_in_here_toast, row.name, andList(here)),
        detail = getString(R.string.mcp_still_uses, label(still)),
        still = still,
        turnOff = getString(R.string.mcp_turn_off_too, label(still))
    )
}
