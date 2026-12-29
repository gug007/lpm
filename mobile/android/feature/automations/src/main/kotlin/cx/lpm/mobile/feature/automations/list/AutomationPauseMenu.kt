package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.GlassGroupButton
import cx.lpm.mobile.feature.automations.R as AutomationsR
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationPauseChoice
import java.time.Instant

/** Holds every automation for a while, each choice saying until when. */
@Composable
internal fun AutomationPauseMenu(
    enabled: Boolean,
    onPause: (Long?) -> Unit,
    modifier: Modifier = Modifier
) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        GlassGroupButton(
            icon = painterResource(R.drawable.ic_pause),
            contentDescription = stringResource(AutomationsR.string.automations_pause_all),
            onClick = { open = true },
            enabled = enabled
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            val choices = remember { AutomationPauseChoice.all(AutomationClock(Instant.now())) }
            ContextMenuSectionHeader(stringResource(AutomationsR.string.automations_pause_title))
            choices.forEach { choice ->
                ContextMenuItem(
                    title = choice.label,
                    subtitle = choice.note,
                    onClick = { onPause(choice.until) }
                )
            }
        }
    }
}
