package cx.lpm.mobile.feature.projects.talk

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkVerb

@DrawableRes
private fun TalkVerb.icon(): Int = when (this) {
    TalkVerb.Start -> DesignR.drawable.ic_play_arrow_fill
    TalkVerb.Stop -> DesignR.drawable.ic_stop_fill
    TalkVerb.Restart -> DesignR.drawable.ic_refresh
    TalkVerb.Action -> DesignR.drawable.ic_bolt
}

/**
 * Services and actions, a row each in the order they run (iOS `TalkStepRows`). A
 * service step switches between start, stop and restart; any step can be dropped.
 */
@Composable
internal fun TalkStepRows(plan: TalkPlan, state: TalkUiState, actions: TalkPlanActions) {
    val running = state.talk.running
    val verbs = TalkVerb.serviceVerbs.map { TalkChoice(it.wire, it.title) }
    Column {
        plan.steps.forEachIndexed { index, step ->
            TalkPlanRow(
                icon = painterResource(step.verb.icon()),
                iconSize = 18.dp,
                title = step.verb.title,
                connects = index < plan.steps.lastIndex,
                change = {
                    ChangeMenu(
                        choices = if (step.verb == TalkVerb.Action) emptyList() else verbs,
                        picked = step.verb.wire,
                        enabled = !running,
                        onPick = { wire ->
                            TalkVerb.entries.firstOrNull { it.wire == wire }
                                ?.let { actions.setStepVerb(index, it) }
                        },
                        onRemove = { actions.removeStep(index) }
                    )
                }
            ) {
                Text(
                    state.stepLine(step),
                    style = TalkPlanValueStyle,
                    color = LpmTheme.colors.label
                )
            }
        }
    }
}
