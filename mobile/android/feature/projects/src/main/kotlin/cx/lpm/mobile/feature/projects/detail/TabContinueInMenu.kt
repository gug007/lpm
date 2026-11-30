package cx.lpm.mobile.feature.projects.detail

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * "Continue In" in a tab's menu (iOS `TabMenuExtras`, the desktop's Continue in): the
 * other agents the tab's conversation can move to, through session memory.
 */
@Composable
internal fun ColumnScope.TabContinueInMenu(
    agents: List<HandoffAgent>,
    onPick: (HandoffAgent) -> Unit
) {
    ContextMenuSubmenu(
        title = stringResource(ProjectsR.string.tab_continue_in),
        icon = painterResource(R.drawable.ic_forward)
    ) {
        agents.forEach { agent ->
            ContextMenuItem(title = agent.name, onClick = { onPick(agent) })
        }
    }
}
