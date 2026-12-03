package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMeter
import cx.lpm.mobile.core.model.formatCost
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToInt

/**
 * What the context meter says in full: how much of the window is left and used, what
 * the session has cost where the agent says, and how far into its plan's week the
 * account is ([weeklyUsed]). [onAppear] reads the plan's limits when nothing has yet.
 */
@Composable
internal fun ConversationContextCard(
    meter: ConversationMeter,
    weeklyUsed: Double?,
    onAppear: () -> Unit,
    modifier: Modifier = Modifier
) {
    val appear by rememberUpdatedState(onAppear)
    LaunchedEffect(Unit) { appear() }
    val colors = LpmTheme.colors
    val usage = meter.usage
    val amber = ContextAmber.text(colors.isDark)
    val style = LpmTheme.typography.footnote
    Column(
        modifier.width(256.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = stringResource(R.string.conversation_context),
                modifier = Modifier.weight(1f),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(
                modifier = Modifier.padding(start = 16.dp),
                text = stringResource(R.string.conversation_context_left, usage.left),
                style = style.copy(
                    fontWeight = if (usage.isLow) FontWeight.SemiBold else FontWeight.Normal
                ),
                color = if (usage.isLow) amber else colors.label
            )
        }
        ContextBar(usage.left, usage.isLow)
        Text(
            text = stringResource(R.string.conversation_context_used, usage.tokens),
            style = style,
            color = colors.tertiaryLabel
        )
        usage.cost?.let {
            CardRow(stringResource(R.string.conversation_context_session), formatCost(it))
        }
        weeklyUsed?.let {
            CardRow(
                stringResource(R.string.conversation_context_week, meter.agent),
                stringResource(R.string.conversation_context_week_used, it.roundToInt())
            )
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(colors.separator))
        Text(
            text = stringResource(R.string.conversation_context_note, meter.agent),
            style = style,
            color = colors.tertiaryLabel
        )
    }
}

@Composable
private fun ContextBar(left: Int, low: Boolean) {
    val colors = LpmTheme.colors
    val used = (100 - left).coerceIn(0, 100) / 100f
    Box(
        Modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(CircleShape)
            .background(colors.label.copy(alpha = 0.12f))
            .clearAndSetSemantics {}
    ) {
        Box(
            Modifier
                .fillMaxWidth(used)
                .height(6.dp)
                .clip(CircleShape)
                .background(if (low) ContextAmber.accent(colors.isDark) else colors.secondaryLabel)
        )
    }
}

@Composable
private fun CardRow(label: String, value: String) {
    val style = LpmTheme.typography.footnote
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            text = label,
            modifier = Modifier.weight(1f),
            style = style,
            color = LpmTheme.colors.secondaryLabel
        )
        Text(
            text = value,
            modifier = Modifier.padding(start = 16.dp),
            style = style.copy(fontFeatureSettings = "tnum"),
            color = LpmTheme.colors.label
        )
    }
}
