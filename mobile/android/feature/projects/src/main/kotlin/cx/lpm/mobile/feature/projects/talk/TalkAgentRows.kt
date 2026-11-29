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
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R

/**
 * A new agent's plan (iOS `TalkAgentRows`): which project, which agent, when (once a
 * time is said) and what it's told.
 */
@Composable
internal fun TalkAgentRows(plan: TalkPlan, state: TalkUiState, actions: TalkPlanActions) {
    val colors = LpmTheme.colors
    val running = state.talk.running
    Column {
        TalkPlanRow(
            icon = painterResource(DesignR.drawable.ic_library_add),
            iconSize = 19.dp,
            title = plan.placeTitle,
            change = {
                ChangeMenu(
                    choices = state.projects,
                    picked = plan.project,
                    enabled = !running,
                    onPick = actions.setProject
                )
            }
        ) {
            if (plan.project.isEmpty()) {
                Text(
                    text = stringResource(R.string.talk_which_project),
                    style = TalkPlanValueStyle,
                    color = colors.orange
                )
            } else {
                Text(
                    state.projectTitle(plan.project),
                    style = TalkPlanValueStyle,
                    color = colors.label
                )
            }
        }
        TalkPlanRow(
            icon = painterResource(DesignR.drawable.ic_auto_awesome_fill),
            iconSize = 18.dp,
            title = stringResource(R.string.talk_start),
            tint = providerMeta(plan.agent).tint,
            change = {
                ChangeMenu(
                    choices = state.agents,
                    picked = plan.agent,
                    enabled = !running && state.agents.isNotEmpty(),
                    onPick = actions.setAgent
                )
            }
        ) {
            Text(
                text = plan.startLine(state.agentLabel(plan.agent)),
                style = TalkPlanValueStyle,
                color = colors.label
            )
        }
        if (plan.later) TalkWhenRow(plan, running, actions)
        TalkPromptRow(plan.prompt, running, actions.setPrompt)
    }
}
