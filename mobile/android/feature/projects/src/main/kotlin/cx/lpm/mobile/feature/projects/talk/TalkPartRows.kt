package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.dimmed
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.feature.projects.R

/**
 * A plan of several (iOS `TalkPartRows`): each part's rows in the order they run, under
 * a line that says what the part is, and any part can be dropped before it runs.
 */
@Composable
internal fun TalkPartRows(plan: TalkPlan, state: TalkUiState, actions: TalkPlanActions) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        plan.parts.forEachIndexed { index, part ->
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                PartDivider(index, part, enabled = !state.talk.running, onDrop = {
                    actions.dropPart(index)
                })
                TalkPlanRows(part, part = index, candidates = part.candidates, state, actions)
            }
        }
    }
}

@Composable
private fun PartDivider(index: Int, part: TalkPlan, enabled: Boolean, onDrop: () -> Unit) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = if (index ==
                0
            ) {
                part.kind.title
            } else {
                stringResource(R.string.talk_then_part, part.kind.title)
            },
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium),
            color = colors.secondaryLabel,
            maxLines = 1
        )
        Box(
            Modifier
                .weight(1f)
                .height(1.dp)
                .background(colors.separator.dimmed(0.6f))
        )
        Box(
            Modifier
                .size(32.dp)
                .clickableNoIndication(
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        onDrop()
                    },
                    enabled = enabled
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_close),
                contentDescription = stringResource(R.string.talk_drop_part, index + 1),
                tint = colors.secondaryLabel,
                modifier = Modifier.size(14.dp)
            )
        }
    }
}
