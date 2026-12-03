package cx.lpm.mobile.feature.terminal.conversation

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/** Above what came in since the reader last looked. */
@Composable
internal fun ConversationNewDivider(modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val spoken = stringResource(R.string.conversation_new_spoken)
    Row(
        modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.weight(1f).height(1.dp).background(colors.blue))
        Text(
            text = stringResource(R.string.conversation_new),
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
            color = colors.blue
        )
    }
}

/** Where a day starts: "Today", "Yesterday", or the date. */
@Composable
internal fun ConversationDayDivider(day: LocalDate, modifier: Modifier = Modifier) {
    val today = LocalDate.now()
    val locale = LocalConfiguration.current.locales[0]
    val label = when (day) {
        today -> stringResource(R.string.conversation_today)

        today.minusDays(1) -> stringResource(R.string.conversation_yesterday)

        else -> {
            val skeleton = if (day.year == today.year) "EEEEMMMd" else "MMMdy"
            day.format(
                DateTimeFormatter.ofPattern(
                    DateFormat.getBestDateTimePattern(locale, skeleton),
                    locale
                )
            )
        }
    }
    ConversationRule(
        label = label,
        rule = 0.18f,
        weight = FontWeight.SemiBold,
        muted = false,
        modifier = modifier.semantics { heading() }
    )
}

/** Above a prompt sent over an hour after what came before it: "2 hours later". */
@Composable
internal fun ConversationGapDivider(label: String, modifier: Modifier = Modifier) {
    ConversationRule(
        label = label,
        rule = 0.09f,
        weight = FontWeight.Medium,
        muted = true,
        modifier = modifier
    )
}

/** A label centred on a rule across the list; [rule] its share of the text colour. */
@Composable
private fun ConversationRule(
    label: String,
    rule: Float,
    weight: FontWeight,
    muted: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .clearAndSetSemantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.weight(1f).height(1.dp).background(colors.label.copy(alpha = rule)))
        Text(
            text = label,
            style = LpmTheme.typography.caption2.copy(fontWeight = weight),
            color = if (muted) colors.tertiaryLabel else colors.secondaryLabel,
            maxLines = 1
        )
        Box(Modifier.weight(1f).height(1.dp).background(colors.label.copy(alpha = rule)))
    }
}

/** The text of the notice the agent's context was compacted with. */
internal const val COMPACTED_NOTICE = "Conversation compacted"

/** The agent's context was compacted: it goes on from a summary of what's above. */
@Composable
internal fun ConversationCompacted(modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val text = buildAnnotatedString {
        withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.Bold)) {
            append(stringResource(R.string.conversation_compacted))
        }
        append(" ")
        append(stringResource(R.string.conversation_compacted_detail))
    }
    Row(
        modifier
            .fillMaxWidth()
            .background(colors.blue.copy(alpha = 0.09f), RoundedCornerShape(10.dp))
            .padding(vertical = 9.dp, horizontal = 12.dp)
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_compress),
            contentDescription = null,
            tint = colors.blue,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = text,
            style = LpmTheme.typography.caption1.copy(fontSize = 12.5.sp, lineHeight = 17.sp),
            color = colors.secondaryLabel
        )
    }
}
