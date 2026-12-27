package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTeammateMessage
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.feature.terminal.R

/**
 * What teammates sent, delivered together, as the desktop draws it: one message as a
 * card of its own, a teammate going idle with nothing to say as a quiet line, and several
 * as one card with a line each.
 */
@Composable
internal fun ConversationTeammates(
    messages: List<ConversationTeammateMessage>,
    at: Long?,
    modifier: Modifier = Modifier
) {
    val time = rememberClockTime(at)
    val only = messages.singleOrNull()
    when {
        only == null -> Group(messages, time, modifier)

        only.state == ConversationTeammateMessage.State.Idle && only.text.isEmpty() ->
            IdleLine(only, time, modifier)

        else -> ConversationTeammateCard(only, time, modifier)
    }
}

/** "3 teammate messages", and when they came, over a line each. */
@Composable
private fun Group(
    messages: List<ConversationTeammateMessage>,
    time: String?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val count = messages.size
    val title = buildAnnotatedString {
        withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.SemiBold)) {
            append(pluralStringResource(R.plurals.conversation_teammate_messages, count, count))
        }
    }
    ConversationGroupCard(
        icon = painterResource(DesignR.drawable.ic_group),
        title = title,
        rows = messages,
        rowKey = { index, _ -> index },
        modifier = modifier,
        trailing = {
            if (time != null) {
                Text(
                    text = time,
                    style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                    color = colors.tertiaryLabel,
                    maxLines = 1
                )
            }
        }
    ) { ConversationTeammateRow(it) }
}

/** "ios-port went idle · 8:05 PM", quietly, after a dot in its color. */
@Composable
private fun IdleLine(
    message: ConversationTeammateMessage,
    time: String?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val tint = checkNotNull(ActionTint.of(message.tint))
    val wentIdle = stringResource(R.string.conversation_teammate_went_idle)
    val words = buildAnnotatedString {
        withStyle(SpanStyle(color = tint.text(colors.isDark), fontWeight = FontWeight.SemiBold)) {
            append(message.name)
        }
        withStyle(SpanStyle(color = colors.secondaryLabel)) {
            append(" $wentIdle")
            if (time != null) append(" · $time")
        }
    }
    Row(
        modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .size(7.dp)
                .background(tint.accent(colors.isDark), CircleShape)
        )
        Text(text = words, style = LpmTheme.typography.caption1)
    }
}
