package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMeter

private val Gap = 8.dp
private val Edge = 8.dp
private val Shape = RoundedCornerShape(14.dp)

/** The context card in a bubble beside what opened it, above it where it fits, gone on a tap elsewhere. */
@Composable
internal fun ConversationContextPopup(
    meter: ConversationMeter,
    weeklyUsed: Double?,
    onAppear: () -> Unit,
    onDismiss: () -> Unit
) {
    val density = LocalDensity.current
    val position = remember(density) {
        BesidePosition(with(density) { Gap.roundToPx() }, with(density) { Edge.roundToPx() })
    }
    Popup(
        popupPositionProvider = position,
        onDismissRequest = onDismiss,
        properties = PopupProperties(focusable = true)
    ) {
        ConversationContextCard(
            meter = meter,
            weeklyUsed = weeklyUsed,
            onAppear = onAppear,
            modifier = Modifier
                .shadow(12.dp, Shape)
                .background(LpmTheme.colors.menuBackground, Shape)
        )
    }
}

/**
 * Above what opened it where it fits, else below, [gap] away and kept [edge] in from the
 * window's sides: its right edge on the opener's, or its left edge given [leading].
 */
internal class BesidePosition(
    private val gap: Int,
    private val edge: Int,
    private val leading: Boolean = false
) : PopupPositionProvider {
    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize
    ): IntOffset {
        val start = if (leading) anchorBounds.left else anchorBounds.right - popupContentSize.width
        val x = start.coerceIn(
            edge,
            (windowSize.width - edge - popupContentSize.width).coerceAtLeast(edge)
        )
        val above = anchorBounds.top - gap - popupContentSize.height
        val y = if (above >= edge) above else anchorBounds.bottom + gap
        return IntOffset(x, y)
    }
}
