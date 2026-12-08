package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** The colors a diagram is drawn in. */
data class DiagramColors(val background: Color, val label: Color, val accent: Color)

/** What a diagram's code draws; with no [picture] it's no diagram, only code. */
class DiagramDrawing(val picture: ImageBitmap? = null, val width: Dp = 0.dp, val height: Dp = 0.dp)

/** Draws the diagrams agents write as code (iOS `DiagramDrawer`). */
interface DiagramDrawer {
    /** What [code] draws, if it has been drawn. */
    fun drawn(code: String, colors: DiagramColors): DiagramDrawing?

    suspend fun draw(code: String, colors: DiagramColors): DiagramDrawing
}

/** With none, a diagram is shown as its code. */
val LocalDiagramDrawer = staticCompositionLocalOf<DiagramDrawer?> { null }

internal fun isDiagram(language: String): Boolean = language.lowercase() in DIAGRAM_LANGUAGES

private val DIAGRAM_LANGUAGES = setOf("mermaid", "mmd")
