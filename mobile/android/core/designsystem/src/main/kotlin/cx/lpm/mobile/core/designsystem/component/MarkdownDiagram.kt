package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.delay

/** What [code] draws, in the theme's colors; null until it's drawn. */
@Composable
internal fun rememberDrawing(drawer: DiagramDrawer, code: String): DiagramDrawing? {
    val theme = LpmTheme.colors
    val colors = DiagramColors(theme.secondarySystemBackground, theme.label, theme.blue)
    var drawing by remember(code) { mutableStateOf(drawer.drawn(code, colors)) }
    LaunchedEffect(drawer, code, colors) {
        val known = drawer.drawn(code, colors)
        if (known == null) delay(SETTLE_MS)
        drawing = known ?: drawer.draw(code, colors)
    }
    return drawing
}

/**
 * A diagram in its code block, or the room it's taken to need until it's drawn (iOS
 * `MarkdownDiagram`). It shrinks to fit, but no smaller than its words can be read at:
 * one still too wide scrolls sideways.
 */
@Composable
internal fun MarkdownDiagram(drawing: DiagramDrawing?, lines: Int, modifier: Modifier = Modifier) {
    val picture = drawing?.picture
    if (picture == null) {
        Spacer(modifier.height((lines * 32).coerceIn(120, 300).dp))
        return
    }
    BoxWithConstraints(modifier.fillMaxWidth().padding(10.dp)) {
        val width = max(drawing.width * SMALLEST, min(drawing.width, maxWidth))
        Image(
            bitmap = picture,
            contentDescription = stringResource(R.string.markdown_code_diagram),
            contentScale = ContentScale.FillBounds,
            modifier = Modifier
                .align(Alignment.Center)
                .horizontalScroll(rememberScrollState(), enabled = width > maxWidth)
                .size(width, drawing.height * (width / drawing.width))
        )
    }
}

/** How long a diagram is on screen before it's drawn, so one scrolled past isn't. */
private const val SETTLE_MS = 120L

private const val SMALLEST = 0.75f
