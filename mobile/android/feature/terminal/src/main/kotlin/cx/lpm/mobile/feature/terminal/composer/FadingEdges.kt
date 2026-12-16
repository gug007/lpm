package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.ScrollState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private val Fade = 28.dp

/**
 * Fades a sideways-scrolling row's edge on a side that has more of it than the [inset]
 * around its items (iOS `FadingRow`).
 */
internal fun Modifier.fadingEdges(scroll: ScrollState, inset: Dp): Modifier =
    graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        val fade = Fade.toPx()
        if (scroll.value > inset.toPx()) {
            drawRect(
                brush = Brush.horizontalGradient(
                    listOf(Color.Transparent, Color.Black),
                    startX = 0f,
                    endX = fade
                ),
                size = Size(fade, size.height),
                blendMode = BlendMode.DstIn
            )
        }
        if (scroll.maxValue - scroll.value > inset.toPx()) {
            drawRect(
                brush = Brush.horizontalGradient(
                    listOf(Color.Black, Color.Transparent),
                    startX = size.width - fade,
                    endX = size.width
                ),
                topLeft = Offset(size.width - fade, 0f),
                size = Size(fade, size.height),
                blendMode = BlendMode.DstIn
            )
        }
    }
