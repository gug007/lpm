package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.usage.ALL_MACHINES
import cx.lpm.mobile.core.data.usage.LOCAL_MACHINE
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageMachine
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.usage.R
import cx.lpm.mobile.feature.usage.ui.groupedCard

@Composable
internal fun ProviderBreakdownCard(
    providers: List<UsageBreakdown>,
    total: Long,
    modifier: Modifier = Modifier
) {
    SectionCard(stringResource(R.string.stats_providers), modifier) {
        if (providers.isEmpty()) {
            EmptyRow(stringResource(R.string.stats_no_providers))
            return@SectionCard
        }
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            providers.sortedByDescending { it.tokens.totalTokens }.forEach { provider ->
                val meta = providerMeta(provider.key)
                val share = provider.tokens.totalTokens.toDouble() / maxOf(1L, total)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        StatusDot(meta.tint, size = 9.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(meta.label, style = StatsMedium, modifier = Modifier.weight(1f))
                        Text(formatTokenCount(provider.tokens.totalTokens), style = StatsFigure)
                    }
                    ShareBar(share, meta.tint)
                    Caption(
                        stringResource(
                            R.string.stats_sessions_share,
                            sessionCount(provider.sessions),
                            formatPercent(share)
                        )
                    )
                }
            }
        }
    }
}

/** The privacy note and how many history files were read, and where. */
@Composable
internal fun StatsFooter(
    totalFiles: Int,
    machine: String,
    machines: List<UsageMachine>,
    modifier: Modifier = Modifier
) {
    val style = LpmTheme.typography.caption2
    val color = LpmTheme.colors.secondaryLabel
    val several = machines.size > 1 && machine != LOCAL_MACHINE
    val files = grouped(totalFiles.toLong())
    val where = when (machine) {
        ALL_MACHINES -> machinesCount(machines, machines.count { it.isCounted })
        else -> machines.firstOrNull { it.id == machine }?.name
    }
    Column(
        modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            stringResource(
                when {
                    !several -> R.string.stats_privacy
                    allMacs(machines) -> R.string.stats_privacy_macs
                    else -> R.string.stats_privacy_computers
                }
            ),
            style = style,
            color = color
        )
        Text(
            if (several && where != null) {
                stringResource(R.string.stats_files_scanned_on, files, where)
            } else {
                stringResource(R.string.stats_files_scanned, files)
            },
            style = style,
            color = color
        )
    }
}

/** A titled card on the Stats screen. */
@Composable
internal fun SectionCard(
    title: String,
    modifier: Modifier = Modifier,
    detail: String? = null,
    content: @Composable () -> Unit
) {
    Column(
        modifier
            .fillMaxWidth()
            .groupedCard()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                title,
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                modifier = Modifier.weight(1f)
            )
            if (detail != null) {
                Text(
                    detail,
                    style = LpmTheme.typography.subheadline,
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1
                )
            }
        }
        content()
    }
}

@Composable
internal fun EmptyRow(text: String) {
    Caption(text, Modifier.padding(vertical = 4.dp))
}

@Composable
internal fun Caption(text: String, modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE) {
    Text(
        text,
        style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
        color = LpmTheme.colors.secondaryLabel,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier
    )
}

@Composable
internal fun sessionCount(count: Int): String =
    pluralStringResource(R.plurals.stats_session_count, count, count)

internal val StatsMedium
    @Composable get() = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium)

internal val StatsFigure
    @Composable get() = LpmTheme.typography.subheadline.copy(
        fontWeight = FontWeight.SemiBold,
        fontFeatureSettings = "tnum"
    )
