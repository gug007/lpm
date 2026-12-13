package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.feature.projects.R

/**
 * A message for an agent already open on the Mac (iOS `TalkSendRows`): which tab gets
 * it, when, and what it says.
 */
@Composable
internal fun TalkSendRows(
    plan: TalkPlan,
    part: Int?,
    state: TalkUiState,
    actions: TalkPlanActions
) {
    val colors = LpmTheme.colors
    val running = state.talk.running
    val tabs = state.tabs
    Column {
        TalkPlanRow(
            icon = painterResource(DesignR.drawable.ic_terminal),
            iconSize = 19.dp,
            title = stringResource(R.string.talk_send_to),
            change = {
                ChangeMenu(
                    choices = tabs,
                    picked = plan.tab,
                    enabled = !running && tabs.isNotEmpty(),
                    onPick = { actions.setTab(it, part) }
                )
            }
        ) {
            Text(
                text = state.tabTitle(plan.tab),
                style = TalkPlanValueStyle,
                color = if (plan.tab.isEmpty()) colors.orange else colors.label
            )
        }
        TalkWhenRow(plan, part, running, actions)
        TalkPromptRow(plan.prompt, running) { actions.setPrompt(it, part) }
    }
}
