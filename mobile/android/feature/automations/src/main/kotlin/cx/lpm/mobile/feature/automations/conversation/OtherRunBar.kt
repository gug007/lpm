package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationLiveRun
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.automationOtherRunTitle
import cx.lpm.mobile.feature.automations.ui.rememberMinuteClock
import java.time.Instant

/**
 * On a finished run's page: the run going now is another one, which is why this page takes
 * no reply (iOS `AutomationOtherRunBar`). It's watched, and stopped, on its own page.
 */
@Composable
fun OtherRunBar(run: AutomationLiveRun, onWatch: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val now by rememberMinuteClock()
    val started = run.since?.let {
        stringResource(
            R.string.chat_started,
            AutomationClock(Instant.ofEpochSecond(now)).relative(it)
        )
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .background(colors.secondarySystemGroupedBackground, RoundedCornerShape(14.dp))
            .padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        StatusDot(color = colors.blue, size = 8.dp)
        Text(
            text = buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) {
                    append(automationOtherRunTitle(run))
                }
                if (started != null) {
                    withStyle(SpanStyle(color = colors.secondaryLabel)) { append(" $started") }
                }
            },
            style = LpmTheme.typography.subheadline,
            modifier = Modifier.weight(1f)
        )
        CapsuleButton(text = stringResource(R.string.chat_watch), onClick = onWatch)
    }
}
