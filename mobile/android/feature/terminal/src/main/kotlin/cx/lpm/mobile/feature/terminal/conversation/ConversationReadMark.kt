package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * At the end of a finished session (iOS `ConversationReadMark`): Mark as Read while its
 * agent is unread, then that it's read, with Undo in the button's place. [onMark] hears
 * whether it's read now.
 */
@Composable
internal fun ConversationReadMark(
    mark: SessionReadMark,
    onMark: (read: Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val tap = { read: Boolean ->
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        onMark(read)
    }
    when (mark) {
        SessionReadMark.Unread -> Box(
            modifier
                .clip(CircleShape)
                .background(colors.tint)
                .clickable(role = Role.Button) { tap(true) }
                .heightIn(min = 28.dp)
                .padding(horizontal = 11.dp),
            contentAlignment = Alignment.Center
        ) {
            Checked(stringResource(R.string.conversation_mark_read), Color.White)
        }

        is SessionReadMark.Read -> Row(
            modifier.heightIn(min = 30.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Checked(stringResource(R.string.conversation_marked_read), colors.secondaryLabel)
            if (mark.undo) {
                Box(
                    Modifier
                        .clip(CircleShape)
                        .clickable(
                            onClickLabel = stringResource(R.string.conversation_read_undo_hint),
                            role = Role.Button
                        ) { tap(false) }
                        .heightIn(min = 30.dp)
                        .padding(horizontal = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Words(stringResource(R.string.conversation_read_undo), colors.tint)
                }
            }
        }
    }
}

@Composable
private fun Checked(text: String, color: Color) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_check),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(14.dp)
        )
        Words(text, color)
    }
}

@Composable
private fun Words(text: String, color: Color) {
    Text(
        text = text,
        style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
        color = color,
        maxLines = 1
    )
}
