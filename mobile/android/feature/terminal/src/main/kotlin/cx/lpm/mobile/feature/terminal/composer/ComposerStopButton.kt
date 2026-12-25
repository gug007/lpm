package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * Stops the agent, as Esc in its terminal would — the desktop's ComposerStopButton: in
 * Send's seat while nothing is typed, and a quieter disc [beside] it once something is.
 * While it's [stopping] another tap does nothing.
 */
@Composable
internal fun ComposerStopButton(
    onStop: () -> Unit,
    modifier: Modifier = Modifier,
    stopping: Boolean = false,
    beside: Boolean = false
) {
    val label = stringResource(if (stopping) R.string.composer_stopping else R.string.composer_stop)
    val ink = if (beside) LpmTheme.colors.label else LpmTheme.colors.systemBackground
    Box(
        modifier
            .size(36.dp)
            .semantics {
                contentDescription = label
                role = Role.Button
            }
            .clickableNoIndication(onClick = onStop, enabled = !stopping),
        contentAlignment = Alignment.Center
    ) {
        Box(
            Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(LpmTheme.colors.label.copy(alpha = if (beside) BESIDE_ALPHA else 1f)),
            contentAlignment = Alignment.Center
        ) {
            if (stopping) {
                ActivityIndicator(size = ActivityIndicatorSize.Small, color = ink)
            } else {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_stop_fill),
                    contentDescription = null,
                    tint = ink,
                    modifier = Modifier.size(13.dp)
                )
            }
        }
    }
}

private const val BESIDE_ALPHA = 0.12f
