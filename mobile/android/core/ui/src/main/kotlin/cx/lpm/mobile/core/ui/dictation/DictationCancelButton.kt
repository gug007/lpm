package cx.lpm.mobile.core.ui.dictation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.dictation.DictationState
import cx.lpm.mobile.core.data.dictation.LONG_TAKE_MS
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.ui.R

/**
 * In the "+" seat during a take, or to dismiss a failed one's notice. A long take is work,
 * so throwing it away asks first; the take goes on meanwhile, as on the desktop.
 */
@Composable
fun DictationCancelButton(
    state: DictationState,
    active: Boolean,
    color: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    seat: Dp = Seat
) {
    // How long the take was when it was asked.
    var asked by remember { mutableStateOf<Long?>(null) }
    val label = stringResource(
        if (active) R.string.ui_dictation_cancel else R.string.ui_dictation_dismiss
    )
    Box(
        modifier
            .size(seat)
            .semantics { contentDescription = label }
            .clickableNoIndication(onClick = {
                val length = if (active) state.takeLengthMs() else 0
                if (length > LONG_TAKE_MS) asked = length else onClick()
            }),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_close),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(22.dp)
        )
    }
    asked?.let { length ->
        LpmConfirmationDialog(
            title = stringResource(R.string.ui_dictation_discard_title, takeClock(length)),
            buttons = listOf(
                AlertButton(
                    stringResource(R.string.ui_dictation_discard),
                    AlertRole.Destructive,
                    onClick = onClick
                ),
                AlertButton(stringResource(R.string.ui_dictation_keep), AlertRole.Cancel)
            ),
            onDismissRequest = { asked = null }
        )
    }
}
