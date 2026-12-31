package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import kotlin.math.floor

/**
 * The token chart by day or hour (Swift Charts' stacked `BarMark`s by provider): the
 * legend along the top, the token axis on the leading edge with solid grid lines, and the
 * time axis with dashed ones every [UsageActivity.stride], labeled from each line. With a
 * bar [picked], the others fade. A tap or a slide says which bar it's on, null for none.
 */
@Composable
internal fun UsageActivityChart(
    axis: UsageActivity,
    clock24: Boolean,
    picked: UsageActivity.Bar?,
    onTap: (UsageActivity.Bar?) -> Unit,
    onSlide: (UsageActivity.Bar?) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val scale = remember(axis) { tokenScale(axis.peak) }
    val labelStyle = LpmTheme.typography.caption2.copy(color = colors.secondaryLabel)
    val yLabels = remember(scale, labelStyle, density) {
        scale.ticks.map { measurer.measure(formatTokenCount(it), labelStyle) }
    }
    val plotLeft = (yLabels.maxOfOrNull { it.size.width } ?: 0) +
        with(density) { (LabelInset + LabelGap).toPx() }
    // Under the legend and the upper half of the top token label, however large the font.
    val labelHeight = yLabels.maxOfOrNull { it.size.height } ?: 0
    val plotTop = maxOf(PlotTop, with(density) { (labelHeight * LEGEND_AND_HALF).toDp() })
    val barAt = { x: Float, width: Int ->
        val index = floor((x - plotLeft) / (width - plotLeft) * axis.count).toInt()
        axis.bars.firstOrNull { it.index == index }
    }
    val tapped by rememberUpdatedState(onTap)
    val slid by rememberUpdatedState(onSlide)
    Box(
        modifier
            .fillMaxWidth()
            .height(ChartHeight)
            .pointerInput(axis, plotLeft) {
                detectTapGestures { tapped(barAt(it.x, size.width)) }
            }
            .pointerInput(axis, plotLeft) {
                detectHorizontalDragGestures { change, _ ->
                    slid(barAt(change.position.x, size.width))
                }
            }
    ) {
        Bars(axis, clock24, picked, scale, yLabels, plotLeft, plotTop, measurer, labelStyle)
        StatsActivityLegend(picked)
        SpokenBars(axis, clock24, picked, onTap, with(density) { plotLeft.toDp() }, plotTop)
    }
}

/** A stop for TalkBack on each bar, with its date and total. */
@Composable
private fun SpokenBars(
    axis: UsageActivity,
    clock24: Boolean,
    picked: UsageActivity.Bar?,
    onTap: (UsageActivity.Bar?) -> Unit,
    left: Dp,
    top: Dp
) {
    val bars = remember(axis) { axis.bars.associateBy { it.index } }
    Row(
        Modifier
            .fillMaxWidth()
            .height(Baseline)
            .padding(start = left, top = top)
    ) {
        repeat(axis.count) { index ->
            val bar = bars[index]
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .then(
                        if (bar == null) {
                            Modifier
                        } else {
                            Modifier.semantics {
                                contentDescription = "${axis.label(bar, clock24)}, ${bar.total}"
                                selected = bar == picked
                                onClick {
                                    onTap(bar)
                                    true
                                }
                            }
                        }
                    )
            )
        }
    }
}

@Composable
private fun Bars(
    axis: UsageActivity,
    clock24: Boolean,
    picked: UsageActivity.Bar?,
    scale: TokenScale,
    yLabels: List<TextLayoutResult>,
    plotLeft: Float,
    top: Dp,
    measurer: TextMeasurer,
    labelStyle: TextStyle
) {
    val claudeColor = providerMeta("claude").tint
    val codexColor = providerMeta("codex").tint
    val grid = LpmTheme.colors.gray.copy(alpha = 0.5f)
    Canvas(Modifier.fillMaxSize()) {
        val plotTop = top.toPx()
        val baseline = Baseline.toPx()
        val plot = Size(size.width - plotLeft, baseline - plotTop)
        val y = { tokens: Long -> baseline - plot.height * tokens / scale.top }

        scale.ticks.forEachIndexed { i, tick ->
            val at = y(tick)
            drawLine(grid, Offset(plotLeft, at), Offset(size.width, at), GridWidth.toPx())
            val label = yLabels[i]
            drawText(
                label,
                topLeft = Offset(
                    plotLeft - LabelGap.toPx() - label.size.width,
                    at - label.size.height / 2f
                )
            )
        }

        val band = if (axis.count > 0) plot.width / axis.count else 0f
        val dash = PathEffect.dashPathEffect(floatArrayOf(Dash.toPx(), Dash.toPx()))
        for (i in 0..axis.count step axis.stride) {
            val x = plotLeft + band * i
            drawLine(
                grid,
                Offset(x, plotTop),
                Offset(x, baseline),
                GridWidth.toPx(),
                pathEffect = dash
            )
            if (i < axis.count) {
                val label = if (axis.hourly) {
                    hourLabel(i, clock24)
                } else {
                    axis.first.plusDays(i.toLong()).monthDayLabel()
                }
                drawText(
                    measurer.measure(label, labelStyle),
                    topLeft = Offset(x + DateLabelInset.toPx(), baseline + DateLabelGap.toPx())
                )
            }
        }

        val width = band * BAR_WIDTH_RATIO
        axis.bars.forEach { bar ->
            val left = plotLeft + band * bar.index + (band - width) / 2
            val claudeTop = y(bar.claude)
            val codexTop = y(bar.claude + bar.codex)
            val seam = if (bar.claude > 0 && bar.codex > 0) 1f else 0f
            val alpha = if (picked == null || picked == bar) 1f else FADED
            drawSegment(
                claudeColor.copy(alpha = alpha),
                left,
                width,
                claudeTop + seam,
                baseline,
                rounded = bar.codex == 0L
            )
            if (bar.codex > 0) {
                drawSegment(
                    codexColor.copy(alpha = alpha),
                    left,
                    width,
                    codexTop,
                    claudeTop,
                    rounded = true
                )
            }
        }
    }
}

private fun DrawScope.drawSegment(
    color: Color,
    left: Float,
    width: Float,
    top: Float,
    bottom: Float,
    rounded: Boolean
) {
    if (bottom - top <= 0f) return
    val radius = if (rounded) CornerRadius(BarCorner.toPx()) else CornerRadius.Zero
    val path = Path().apply {
        addRoundRect(
            RoundRect(
                left = left,
                top = top,
                right = left + width,
                bottom = bottom,
                topLeftCornerRadius = radius,
                topRightCornerRadius = radius
            )
        )
    }
    drawPath(path, color)
}

private val ChartHeight = 200.dp
private val PlotTop = 19.3.dp
private val Baseline = 180.3.dp
private val LabelInset = 3.7.dp
private val LabelGap = 5.dp
private val DateLabelInset = 3.dp
private val DateLabelGap = 5.dp
private val GridWidth = 0.5.dp
private val Dash = 2.dp
private val BarCorner = 1.7.dp
private const val LEGEND_AND_HALF = 1.45f
private const val BAR_WIDTH_RATIO = 0.7f
private const val FADED = 0.34f
