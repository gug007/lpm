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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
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
    Text(
        text = label,
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .semantics { heading() },
        style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
        color = LpmTheme.colors.secondaryLabel,
        textAlign = TextAlign.Center
    )
}
