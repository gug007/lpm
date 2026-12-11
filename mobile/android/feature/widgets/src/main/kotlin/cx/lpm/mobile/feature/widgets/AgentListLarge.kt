package cx.lpm.mobile.feature.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.background
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetItem

/** What a tall widget knows of its answers: whether the app locks itself, and what's on its way. */
internal data class WidgetAnswering(
    val locked: Boolean = false,
    val sending: AgentWidgetAnswer? = null
)

/**
 * The tall Agents widget under its header (iOS `AgentListLarge`): the first agent whose
 * question can be answered from here with its question open, then as many other agents as
 * fit.
 */
@Composable
internal fun AgentListLarge(
    items: List<AgentWidgetItem>,
    answering: WidgetAnswering,
    widthDp: Float,
    heightDp: Float,
    line: @Composable (AgentWidgetItem) -> Unit
) {
    val context = LocalContext.current
    val asking = items.firstOrNull { it.row.ask != null }
    val ask = asking?.row?.ask
    if (ask == null) {
        val rows = (heightDp / (AgentAskFit.ROW_DP + AgentAskFit.RULE_DP)).toInt()
        Divided(items.take(rows.coerceIn(1, AgentAskFit.MAX_ROWS)), line)
        return
    }
    val others = items.filter { it !== asking }
    val fit = AgentAskFit.of(context, ask, others.size, heightDp, widthDp)
    Column(GlanceModifier.fillMaxWidth()) {
        line(asking)
        Spacer(GlanceModifier.height(4.dp))
        AgentWidgetAskCard(asking, ask, answering, fit)
        if (fit.rows > 0) {
            Spacer(GlanceModifier.height(AgentAskFit.GAP_DP.dp))
            Divided(others.take(fit.rows), line)
        }
    }
}

@Composable
private fun Divided(items: List<AgentWidgetItem>, line: @Composable (AgentWidgetItem) -> Unit) {
    Column(GlanceModifier.fillMaxWidth()) {
        items.forEachIndexed { index, item ->
            Column(GlanceModifier.fillMaxWidth()) {
                if (index > 0) {
                    Box(
                        GlanceModifier
                            .fillMaxWidth()
                            .height(AgentAskFit.RULE_DP.dp)
                            .background(Palette.separator)
                    ) {
                    }
                }
                line(item)
            }
        }
    }
}
