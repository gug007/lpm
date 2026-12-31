package cx.lpm.mobile.feature.projects.talk

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.feature.projects.R

@DrawableRes
private fun TalkVerb.icon(): Int = when (this) {
    TalkVerb.Start -> DesignR.drawable.ic_play_arrow_fill
    TalkVerb.Stop -> DesignR.drawable.ic_stop_fill
    TalkVerb.Restart -> DesignR.drawable.ic_refresh
    TalkVerb.Action -> DesignR.drawable.ic_bolt
}

/**
 * Services and actions, a row each in the order they run (iOS `TalkStepRows`). A
 * service step switches between start, stop and restart and picks its services; any
 * step moves or goes, and another can be added.
 */
@Composable
internal fun TalkStepRows(
    plan: TalkPlan,
    part: Int?,
    state: TalkUiState,
    actions: TalkPlanActions
) {
    val running = state.talk.running
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Column {
            plan.steps.forEachIndexed { index, step ->
                TalkPlanRow(
                    icon = painterResource(step.verb.icon()),
                    iconSize = 18.dp,
                    title = step.verb.title,
                    connects = index < plan.steps.lastIndex,
                    change = {
                        StepMenu(plan, step, index, part, state, actions, enabled = !running)
                    }
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            state.stepLine(step),
                            style = TalkPlanValueStyle,
                            color = LpmTheme.colors.label
                        )
                        TalkStepCommand(step)
                    }
                }
            }
        }
        if (plan.steps.isNotEmpty()) AddStep(enabled = !running) { actions.addStep(part) }
    }
}

/** A step's Change menu: its verb, its services, its place in the list, and Remove. */
@Composable
private fun StepMenu(
    plan: TalkPlan,
    step: TalkStep,
    index: Int,
    part: Int?,
    state: TalkUiState,
    actions: TalkPlanActions,
    enabled: Boolean
) {
    var open by remember { mutableStateOf(false) }
    // A submenu keeps the rows it opened with: they read the step as it is now.
    val live by rememberUpdatedState(step)
    val check = painterResource(DesignR.drawable.ic_check)
    val selected = stringResource(R.string.auto_pull_selected)
    Box {
        TalkPlanRowLabel(
            title = stringResource(R.string.talk_change),
            onClick = { open = true },
            enabled = enabled
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            if (step.verb != TalkVerb.Action) {
                TalkChoiceItems(
                    choices = TalkVerb.serviceVerbs.map { TalkChoice(it.wire, it.title) },
                    picked = step.verb.wire,
                    onPick = { wire ->
                        TalkVerb.entries.firstOrNull { it.wire == wire }
                            ?.let { actions.setStepVerb(index, it, part) }
                    }
                )
                val services = state.services[step.project].orEmpty()
                if (services.size > 1) {
                    ContextMenuSubmenu(
                        title = stringResource(R.string.talk_services),
                        subtitle = if (step.services.isEmpty()) {
                            stringResource(R.string.talk_every_service_short)
                        } else {
                            step.services.joinToString(", ")
                        }
                    ) {
                        ContextMenuItem(
                            title = stringResource(R.string.talk_every_service),
                            onClick = { actions.toggleStepService(index, null, part) },
                            icon = check.takeIf { live.services.isEmpty() },
                            iconDescription = selected
                        )
                        services.forEach { name ->
                            ContextMenuItem(
                                title = name,
                                onClick = { actions.toggleStepService(index, name, part) },
                                icon = check.takeIf { name in live.services },
                                iconDescription = selected,
                                keepsMenuOpen = true
                            )
                        }
                    }
                }
            }
            if (plan.steps.size > 1) {
                ContextMenuItem(
                    title = stringResource(R.string.talk_move_up),
                    onClick = { actions.moveStep(index, index - 1, part) },
                    icon = painterResource(DesignR.drawable.ic_arrow_upward),
                    enabled = index > 0
                )
                ContextMenuItem(
                    title = stringResource(R.string.talk_move_down),
                    onClick = { actions.moveStep(index, index + 1, part) },
                    icon = painterResource(DesignR.drawable.ic_arrow_downward),
                    enabled = index < plan.steps.lastIndex
                )
            }
            ContextMenuItem(
                title = stringResource(R.string.talk_remove),
                onClick = { actions.removeStep(index, part) },
                destructive = true
            )
        }
    }
}

/** "+ Step": another step, every service of the first step's project started. */
@Composable
private fun AddStep(enabled: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    val ink = if (enabled) colors.tint else colors.tertiaryLabel
    val label = stringResource(R.string.talk_add_step)
    Row(
        Modifier
            .padding(start = 48.dp)
            .defaultMinSize(minHeight = 32.dp)
            .clickableNoIndication(onClick = onClick, enabled = enabled)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
                if (enabled) {
                    onClick {
                        onClick()
                        true
                    }
                }
            },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_add),
            contentDescription = null,
            tint = ink,
            modifier = Modifier.size(16.dp)
        )
        Text(
            stringResource(R.string.talk_step),
            style = LpmTheme.typography.subheadline,
            color = ink
        )
    }
}
