package cx.lpm.mobile.feature.usage.stats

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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.usage.ui.ScalingText

/**
 * Over the Stats chart (iOS `StatsActivityLegend`): which color is whose and, with a bar
 * picked, its tokens of each agent, their total and what they'd cost.
 */
@Composable
internal fun StatsActivityLegend(bar: UsageActivity.Bar?, modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Entry("claude", bar?.claude)
        Entry("codex", bar?.codex)
        if (bar != null) {
            ScalingText(
                bar.total,
                numberStyle().copy(textAlign = TextAlign.End),
                LpmTheme.colors.label,
                minScale = 0.6f,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun Entry(provider: String, tokens: Long?) {
    val meta = providerMeta(provider)
    Row(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(7.3.dp).background(meta.tint, CircleShape))
        Text(
            meta.short,
            style = LpmTheme.typography.caption2,
            color = LpmTheme.colors.secondaryLabel,
            maxLines = 1
        )
        if (tokens != null) Number(formatTokenCount(tokens))
    }
}

@Composable
private fun Number(text: String) = Text(text, style = numberStyle(), maxLines = 1)

@Composable
private fun numberStyle() = LpmTheme.typography.caption2.copy(
    fontWeight = FontWeight.SemiBold,
    fontFeatureSettings = "tnum"
)
