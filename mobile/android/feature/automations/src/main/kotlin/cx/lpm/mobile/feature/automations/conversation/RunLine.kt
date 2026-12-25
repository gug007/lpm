package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationRunHere
import cx.lpm.mobile.feature.automations.format.automationRunningFor
import cx.lpm.mobile.feature.automations.ui.rememberMinuteClock

/**
 * Over what a run has said so far: how long it has been at it, or that it's stopping, and
 * what there is to know about that.
 */
@Composable
fun RunLine(here: AutomationRunHere, modifier: Modifier = Modifier, note: String? = null) {
    val now by rememberMinuteClock()
    val style = LpmTheme.typography.caption1
    val color = LpmTheme.colors.secondaryLabel
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (here.stopping) {
                StatusDot(color = color, size = 7.dp)
            } else {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            }
            Text(
                text = if (here.stopping) "Stopping…" else automationRunningFor(here.since, now),
                style = style,
                color = color
            )
        }
        if (note != null) Text(note, style = style, color = color)
    }
}
