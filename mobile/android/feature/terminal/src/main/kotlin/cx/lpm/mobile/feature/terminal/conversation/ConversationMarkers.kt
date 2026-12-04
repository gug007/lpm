package cx.lpm.mobile.feature.terminal.conversation

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/** Above what came in since the reader last looked; fainter in the compact chat. */
@Composable
internal fun ConversationNewDivider(modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val compact = compactChat()
    val spoken = stringResource(R.string.conversation_new_spoken)
    Row(
        modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .weight(1f)
                .height(1.dp)
                .background(if (compact) colors.blue.copy(alpha = 0.5f) else colors.blue)
        )
        Text(
            text = stringResource(R.string.conversation_new),
            style = LpmTheme.typography.let { if (compact) it.caption2 else it.caption1 }
                .copy(fontWeight = FontWeight.SemiBold),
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
    ConversationRule(label, faint = false, modifier = modifier.semantics { heading() })
}

/** Above a prompt sent over an hour after what came before it: "2 hours later". */
@Composable
internal fun ConversationGapDivider(label: String, modifier: Modifier = Modifier) {
    ConversationRule(label, faint = true, modifier = modifier)
}

/** A label centred on a rule across the list: a day's, or [faint], a gap's. */
@Composable
private fun ConversationRule(label: String, faint: Boolean, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val rule = colors.label.copy(alpha = if (faint) 0.09f else 0.18f)
    Row(
        modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .clearAndSetSemantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.weight(1f).height(1.dp).background(rule))
        Text(
            text = label,
            style = LpmTheme.typography.caption2.copy(
                fontWeight = if (faint) FontWeight.Medium else FontWeight.SemiBold
            ),
            color = if (faint) colors.tertiaryLabel else colors.secondaryLabel,
            maxLines = 1
        )
        Box(Modifier.weight(1f).height(1.dp).background(rule))
    }
}
