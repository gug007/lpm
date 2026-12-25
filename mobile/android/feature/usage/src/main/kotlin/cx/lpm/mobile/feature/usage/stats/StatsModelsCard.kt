package cx.lpm.mobile.feature.usage.stats

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UsageModelRow
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.usage.R

/**
 * The models used in the period: each one's share of the tokens and its cost (iOS
 * `StatsModelsCard`), as the desktop's Breakdown card lists them.
 */
@Composable
internal fun StatsModelsCard(rows: List<UsageModelRow>, modifier: Modifier = Modifier) {
    var showsAll by rememberSaveable { mutableStateOf(false) }
    val medium = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium)
    SectionCard(stringResource(R.string.stats_models_title), modifier.animateContentSize()) {
        ModelsTable(if (showsAll) rows else rows.take(MODELS_CAP))
        if (rows.size > MODELS_CAP) {
            LinkButton(
                text = if (showsAll) {
                    stringResource(R.string.stats_models_less)
                } else {
                    stringResource(R.string.stats_models_all, rows.size)
                },
                onClick = { showsAll = !showsAll },
                textStyle = medium
            )
        }
    }
}

/** Three columns, the last two as wide as their widest cell and the name in what's left. */
@Composable
private fun ModelsTable(rows: List<UsageModelRow>) {
    val spacing = Arrangement.spacedBy(12.dp)
    Row {
        Column(Modifier.weight(1f), verticalArrangement = spacing) {
            rows.forEach { ModelName(it) }
        }
        Spacer(Modifier.width(16.dp))
        Column(horizontalAlignment = Alignment.End, verticalArrangement = spacing) {
            rows.forEach { Cell(shareText(it.share), secondary = true) }
        }
        Spacer(Modifier.width(16.dp))
        Column(horizontalAlignment = Alignment.End, verticalArrangement = spacing) {
            rows.forEach { row ->
                Cell(
                    row.cost?.let(::costText) ?: stringResource(R.string.stats_models_no_price),
                    secondary = row.cost == null
                )
            }
        }
    }
}

@Composable
private fun ModelName(row: UsageModelRow) {
    val meta = providerMeta(row.provider)
    val spoken = stringResource(R.string.stats_models_name, row.name, meta.label)
    Row(verticalAlignment = Alignment.CenterVertically) {
        StatusDot(meta.tint, size = 9.dp)
        Spacer(Modifier.width(8.dp))
        Text(
            row.name,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.semantics { contentDescription = spoken }
        )
    }
}

@Composable
private fun Cell(text: String, secondary: Boolean) {
    Text(
        text,
        style = LpmTheme.typography.subheadline.copy(
            fontWeight = if (secondary) FontWeight.Normal else FontWeight.SemiBold,
            fontFeatureSettings = "tnum"
        ),
        color = if (secondary) LpmTheme.colors.secondaryLabel else LpmTheme.colors.label,
        maxLines = 1
    )
}

internal fun shareText(share: Double): String = if (share < 0.005) "<1%" else formatPercent(share)

internal fun costText(cost: Double): String = if (cost < 0.005) "<$0.01" else formatUsd(cost)

private const val MODELS_CAP = 4
