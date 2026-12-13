package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.feature.projects.R

/**
 * A new agent's model and effort level (iOS `TalkModelMenus`), for an agent that offers
 * models; "" is the agent's default.
 */
@Composable
internal fun TalkModelMenus(
    plan: TalkPlan,
    state: TalkUiState,
    enabled: Boolean,
    onModel: (String) -> Unit,
    onEffort: (String) -> Unit
) {
    val models = state.models[plan.agent].orEmpty()
    if (models.isEmpty()) return
    val efforts = models.firstOrNull { it.value == plan.model }?.efforts.orEmpty()
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        PickMenu(
            title = if (plan.model.isEmpty()) {
                stringResource(R.string.talk_default_model)
            } else {
                models.firstOrNull { it.value == plan.model }?.label ?: plan.model
            },
            choices = models.map { TalkChoice(it.value, it.label) },
            picked = plan.model,
            enabled = enabled,
            onPick = onModel
        )
        if (efforts.isNotEmpty()) {
            PickMenu(
                title = if (plan.effort.isEmpty()) {
                    stringResource(R.string.talk_default_effort)
                } else {
                    efforts.firstOrNull { it.value == plan.effort }?.label ?: plan.effort
                },
                choices = efforts.map { TalkChoice(it.value, it.label) },
                picked = plan.effort,
                enabled = enabled,
                onPick = onEffort
            )
        }
    }
}

/** A menu's title with the up-down chevron, opening its [choices]. */
@Composable
private fun PickMenu(
    title: String,
    choices: List<TalkChoice>,
    picked: String,
    enabled: Boolean,
    onPick: (String) -> Unit
) {
    val colors = LpmTheme.colors
    val ink = if (enabled) colors.tint else colors.tertiaryLabel
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier
                .defaultMinSize(minHeight = 30.dp)
                .clickableNoIndication(onClick = { open = true }, enabled = enabled),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(title, style = LpmTheme.typography.subheadline, color = ink)
            Icon(
                painter = painterResource(DesignR.drawable.ic_unfold_more),
                contentDescription = null,
                tint = ink,
                modifier = Modifier.size(12.dp)
            )
        }
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            TalkChoiceItems(choices, picked, onPick)
        }
    }
}
