package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.usage.EarlierUsage
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.usage.ui.MessageCard
import cx.lpm.mobile.feature.usage.ui.groupedCard

/** A period with no usage in it, with the way to the shortest longer one that has some. */
@Composable
internal fun StatsEmptyCard(
    text: StatsEmptyText,
    earlier: EarlierUsage.Answer,
    onOpenPeriod: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    MessageCard(modifier) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_bar_chart),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(40.dp)
        )
        Text(text.title, style = LpmTheme.typography.headline, textAlign = TextAlign.Center)
        Text(
            text.body,
            style = LpmTheme.typography.subheadline,
            color = colors.secondaryLabel,
            textAlign = TextAlign.Center
        )
        if (text.action != null && earlier is EarlierUsage.Answer.Period) {
            LinkButton(
                text = text.action,
                onClick = { onOpenPeriod(earlier.days) },
                modifier = Modifier.padding(top = 2.dp),
                textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium)
            )
        } else if (earlier == EarlierUsage.Answer.Never) {
            Agents(Modifier.padding(top = 2.dp))
        }
    }
}

@Composable
private fun Agents(modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        listOf("claude", "codex").forEach { key ->
            val meta = providerMeta(key)
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                StatusDot(meta.tint)
                Text(
                    meta.label,
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
    }
}
