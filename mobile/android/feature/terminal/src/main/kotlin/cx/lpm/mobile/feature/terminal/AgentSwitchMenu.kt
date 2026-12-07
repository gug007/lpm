package cx.lpm.mobile.feature.terminal

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.SwitchableAgent

/**
 * The agents under the title, a section per state, the tab on screen ticked. Listed
 * only while the menu is open.
 */
@Composable
internal fun AgentSwitchMenu(expanded: Boolean, onDismiss: () -> Unit, agents: TitleAgents) {
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        val now = System.currentTimeMillis()
        agents.groups().forEachIndexed { index, group ->
            if (index > 0) ContextMenuDivider()
            ContextMenuSectionHeader(group.title)
            group.agents.forEach { agent ->
                AgentItem(agent, agent.isOn(agents.project, agents.terminalId), now, agents.onOpen)
            }
        }
    }
}

@Composable
private fun AgentItem(
    agent: SwitchableAgent,
    current: Boolean,
    now: Long,
    onOpen: (SwitchableAgent) -> Unit
) {
    ContextMenuItem(
        title = agent.row.title,
        subtitle = agent.detail(now),
        onClick = { if (!current) onOpen(agent) },
        icon = painterResource(if (current) DesignR.drawable.ic_check else symbol(agent.row.state))
    )
}

private fun symbol(state: AgentState): Int = when (state) {
    AgentState.NeedsYou -> DesignR.drawable.ic_notifications
    AgentState.Error -> DesignR.drawable.ic_error
    AgentState.Working -> DesignR.drawable.ic_more_horiz
    AgentState.Done -> DesignR.drawable.ic_check_circle
    AgentState.Idle -> DesignR.drawable.ic_circle
}
