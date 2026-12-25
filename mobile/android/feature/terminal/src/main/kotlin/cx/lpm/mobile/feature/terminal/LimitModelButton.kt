package cx.lpm.mobile.feature.terminal

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.LimitStop
import kotlinx.coroutines.delay

/**
 * How long a switch this phone asked for covers the button before the Mac's new turn takes
 * the bar away.
 */
private const val SWITCH_WAIT_MS = 10_000L

/**
 * Carries a conversation stopped at one model's limit on with a model that still has room
 * (iOS `LimitModelButton`). The bar stays while the Mac switches, so the button says so.
 */
@Composable
internal fun LimitModelButton(to: LimitStop.SwitchTo, onSwitch: () -> Unit) {
    var switching by remember { mutableStateOf(false) }
    LimitBarButton(
        text = if (switching) {
            stringResource(R.string.terminal_limit_switching)
        } else {
            stringResource(R.string.terminal_limit_switch_to, to.label)
        },
        onClick = {
            switching = true
            onSwitch()
        },
        enabled = !switching
    )
    LaunchedEffect(switching) {
        if (switching) {
            delay(SWITCH_WAIT_MS)
            switching = false
        }
    }
}
