package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.model.UsageSession
import cx.lpm.mobile.core.model.usageModelName
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.usage.R

@Composable
internal fun StatsSessionRow(
    session: UsageSession,
    project: String,
    now: Long,
    machineName: String?,
    modifier: Modifier = Modifier
) {
    val meta = providerMeta(session.provider)
    val price = estimateSessionCost(session)?.let(::formatPrice)
    val spokenPrice = price?.let { stringResource(R.string.stats_session_cost, it) }
        ?: stringResource(R.string.stats_models_no_price)
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        StatusDot(meta.tint, size = 9.dp)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(project, style = StatsMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val ago = relativeUsageTime(session.lastAt, now)
            val model = usageModelName(session.model)
            Caption(
                if (machineName != null) {
                    stringResource(R.string.stats_session_meta_machine, model, machineName, ago)
                } else {
                    stringResource(R.string.stats_session_meta, model, ago)
                },
                maxLines = 1
            )
        }
        Spacer(Modifier.width(8.dp))
        Column(
            horizontalAlignment = Alignment.End,
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Text(formatTokenCount(session.tokens.totalTokens), style = StatsFigure)
            Caption(price ?: "—", Modifier.semantics { contentDescription = spokenPrice })
        }
    }
}
