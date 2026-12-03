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
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * Send's place while the agent works and nothing is typed: stops it, as Esc in its
 * terminal would — the desktop's ComposerStopButton. Send comes back with the first
 * word, to queue it.
 */
@Composable
internal fun ComposerStopButton(onStop: () -> Unit, modifier: Modifier = Modifier) {
    val label = stringResource(R.string.composer_stop)
    Box(
        modifier
            .size(36.dp)
            .semantics {
                contentDescription = label
                role = Role.Button
            }
            .clickableNoIndication(onClick = onStop),
        contentAlignment = Alignment.Center
    ) {
        Box(
            Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(LpmTheme.colors.label),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_stop_fill),
                contentDescription = null,
                tint = LpmTheme.colors.systemBackground,
                modifier = Modifier.size(13.dp)
            )
        }
    }
}
