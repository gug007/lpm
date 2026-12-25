package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.feature.terminal.conversation.rememberClockTime

/**
 * The limit bar's word that the conversation goes on by itself at the reset, and its Cancel
 * (iOS `LimitContinuesRow`).
 */
@Composable
internal fun LimitContinuesRow(at: Long, now: Long, onCancel: () -> Unit) {
    val ink = LpmTheme.colors.label
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = stringResource(R.string.terminal_limit_continues_when, limitWhenWords(at, now)),
            style = LpmTheme.typography.footnote,
            color = ink.copy(alpha = 0.7f),
            modifier = Modifier.weight(1f)
        )
        Text(
            text = stringResource(R.string.terminal_limit_cancel),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = ink,
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(ink.copy(alpha = 0.08f))
                .clickable(role = Role.Button, onClick = onCancel)
                .padding(horizontal = 12.dp, vertical = 7.dp)
        )
    }
}

/** "at 3:00 PM", "tomorrow 3:00 PM": [at] by the phone's clock, partway through a sentence. */
@Composable
internal fun limitWhenWords(at: Long, now: Long): String =
    LimitStop.whenWords(at, rememberClockTime(at).orEmpty(), now)
