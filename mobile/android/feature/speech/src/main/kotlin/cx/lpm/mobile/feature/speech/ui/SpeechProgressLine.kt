package cx.lpm.mobile.feature.speech.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * How far through the reading is, a hairline along the mini player's bottom; while
 * the Mac renders, a stretch of it runs across instead.
 */
@Composable
internal fun SpeechProgressLine(progress: Double, loading: Boolean, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val track = colors.label.copy(alpha = 0.08f)
    val fill = colors.tint
    val phase = if (loading) {
        rememberInfiniteTransition(label = "preparing").animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                tween(RUN_MS, easing = LinearEasing),
                RepeatMode.Restart
            ),
            label = "phase"
        )
    } else {
        null
    }
    Box(
        modifier
            .fillMaxWidth()
            .height(2.5.dp)
            .clip(CircleShape)
            .drawBehind {
                val radius = CornerRadius(size.height / 2)
                drawRoundRect(track, cornerRadius = radius)
                if (phase != null) {
                    val stretch = size.width * STRETCH
                    val x = size.width * (1 + STRETCH) * phase.value - stretch
                    drawRoundRect(
                        fill.copy(alpha = 0.6f),
                        Offset(x, 0f),
                        Size(stretch, size.height),
                        radius
                    )
                } else {
                    val width = size.width * progress.coerceIn(0.0, 1.0).toFloat()
                    drawRoundRect(fill, size = Size(width, size.height), cornerRadius = radius)
                }
            }
    )
}

private const val RUN_MS = 1200
private const val STRETCH = 0.3f
