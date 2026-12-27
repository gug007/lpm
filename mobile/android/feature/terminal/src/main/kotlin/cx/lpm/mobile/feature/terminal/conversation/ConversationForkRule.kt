package cx.lpm.mobile.feature.terminal.conversation

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationForkMark
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.feature.terminal.R
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * Where this chat and a fork of it part, with the way to the other one while its tab is
 * open (iOS `ConversationForkRule`, the desktop's ConversationForkMark).
 */
@Composable
internal fun ConversationForkRule(
    mark: ConversationForkMark,
    onOpen: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val lead = stringResource(
        if (mark.kind == ConversationForkMark.Kind.From) {
            R.string.conversation_fork_from
        } else {
            R.string.conversation_fork_into
        }
    )
    val time = chatMoment(mark.at)
    val rule = colors.label.copy(alpha = 0.12f)
    val labelStyle = SpanStyle(fontWeight = FontWeight.SemiBold, color = colors.secondaryLabel)
    Column(
        modifier.fillMaxWidth().padding(vertical = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().semantics { contentDescription = "$lead ${mark.label}, $time" }
        ) {
            val textWidth = maxWidth - (RULE_MIN + RULE_GAP) * 2
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(RULE_GAP),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.weight(1f).height(1.dp).background(rule))
                Text(
                    text = buildAnnotatedString {
                        appendInlineContent(ICON, "⑂")
                        append(" $lead ")
                        withStyle(labelStyle) { append(mark.label) }
                        append(" · $time")
                    },
                    style = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.Medium),
                    color = colors.tertiaryLabel,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    inlineContent = mapOf(
                        ICON to
                            InlineTextContent(
                                Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)
                            ) {
                                Icon(
                                    painter = painterResource(DesignR.drawable.ic_fork_right),
                                    contentDescription = null,
                                    tint = colors.tertiaryLabel
                                )
                            }
                    ),
                    modifier = Modifier.widthIn(max = textWidth)
                )
                Box(Modifier.weight(1f).height(1.dp).background(rule))
            }
        }
        if (onOpen != null) {
            LinkButton(
                text = stringResource(
                    if (mark.kind == ConversationForkMark.Kind.From) {
                        R.string.conversation_fork_open_original
                    } else {
                        R.string.conversation_fork_open
                    }
                ),
                onClick = onOpen,
                textStyle = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
}

private val RULE_MIN = 16.dp
private val RULE_GAP = 10.dp

/** A moment in a chat: its time today, else its day too (iOS `conversationWhen`). */
@Composable
internal fun chatMoment(at: Long): String {
    val clock = rememberClockTime(at).orEmpty()
    val locale = LocalConfiguration.current.locales[0]
    val yesterday = stringResource(R.string.conversation_yesterday)
    return remember(at, clock, locale, yesterday) {
        val zone = ZoneId.systemDefault()
        val day = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
        val today = LocalDate.now(zone)
        when (day) {
            today -> clock

            today.minusDays(1) -> "$yesterday $clock"

            else -> {
                val skeleton = if (day.year == today.year) "EEEMMMd" else "MMMdy"
                val pattern = DateFormat.getBestDateTimePattern(locale, skeleton)
                "${day.format(DateTimeFormatter.ofPattern(pattern, locale))} $clock"
            }
        }
    }
}

private const val ICON = "fork"
