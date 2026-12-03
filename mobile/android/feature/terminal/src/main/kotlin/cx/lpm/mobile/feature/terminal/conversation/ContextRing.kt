package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** The desktop's amber accent, which the context meter turns once little is left. */
internal val ContextAmber = checkNotNull(ActionTint.of("amber"))

/** How much of a context window is used, as a ring that fills clockwise, amber once little is left. */
@Composable
internal fun ContextRing(left: Int, low: Boolean, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val track = colors.label.copy(alpha = 0.14f)
    val fill = if (low) ContextAmber.accent(colors.isDark) else colors.secondaryLabel
    val used = (100 - left).coerceIn(0, 100) / 100f
    Canvas(modifier.size(14.dp).padding(1.125.dp)) {
        val stroke = 2.25.dp.toPx()
        drawCircle(track, style = Stroke(width = stroke))
        drawArc(
            color = fill,
            startAngle = -90f,
            sweepAngle = 360f * used,
            useCenter = false,
            style = Stroke(width = stroke, cap = StrokeCap.Round)
        )
    }
}
