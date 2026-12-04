package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first

/**
 * A block's words while its message may be read aloud: a quick tap on them (not on a
 * link, and not a held press, which selects) reads on from the character under it
 * through [onSpokenTap], and each new [follow] brings the [sentence] being spoken into
 * view with a margin around it. The block's words start [lead] characters into [text].
 */
@Composable
internal fun MarkdownSpokenText(
    text: AnnotatedString,
    style: TextStyle,
    block: Int,
    modifier: Modifier = Modifier,
    sentence: TextRange? = null,
    follow: Int? = null,
    onSpokenTap: ((block: Int, offset: Int) -> Unit)? = null,
    lead: Int = 0
) {
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val requester = remember { BringIntoViewRequester() }
    val margin = with(LocalDensity.current) { FollowMargin.toPx() }
    if (follow != null && sentence != null) {
        LaunchedEffect(follow, sentence) {
            val shown = snapshotFlow { layout }.filterNotNull().first()
            val end = minOf(sentence.max, shown.layoutInput.text.length)
            if (end <= sentence.min) return@LaunchedEffect
            val bounds = shown.getPathForRange(sentence.min, end).getBounds()
            requester.bringIntoView(
                Rect(0f, bounds.top - margin, shown.size.width.toFloat(), bounds.bottom + margin)
            )
        }
    }
    val tap by rememberUpdatedState(onSpokenTap)
    val taps = if (onSpokenTap == null) {
        Modifier
    } else {
        Modifier.pointerInput(block, lead) {
            detectQuickTap { position ->
                val shown = layout ?: return@detectQuickTap
                val offset = shown.getOffsetForPosition(position)
                val onLink = text.getLinkAnnotations(offset, offset + 1).isNotEmpty()
                if (!onLink) tap?.invoke(block, (offset - lead).coerceAtLeast(0))
            }
        }
    }
    Text(
        text = text,
        style = style,
        onTextLayout = { layout = it },
        modifier = modifier
            .bringIntoViewRequester(requester)
            .then(taps)
    )
}

/**
 * A block's [content], brought into view with a margin around it each time [follow]
 * changes: what a message read a block at a time follows. Nothing while [follow] is null.
 */
@Composable
internal fun FollowedBlock(
    follow: Int?,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    val requester = remember { BringIntoViewRequester() }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val margin = with(LocalDensity.current) { FollowMargin.toPx() }
    if (follow != null) {
        LaunchedEffect(follow) {
            val shown = snapshotFlow { size }.first { it != IntSize.Zero }
            requester.bringIntoView(
                Rect(0f, -margin, shown.width.toFloat(), shown.height + margin)
            )
        }
    }
    Column(
        modifier
            .onSizeChanged { size = it }
            .bringIntoViewRequester(requester),
        content = content
    )
}

/**
 * A press lifted where it went down before it was held, and not taken by what's under
 * it (a link). Nothing is consumed, so selection and links see the same press.
 */
private suspend fun PointerInputScope.detectQuickTap(onTap: (Offset) -> Unit) {
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false)
        val up = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
            liftedInPlace(down, viewConfiguration.touchSlop)
        }
        if (up != null && !up.isConsumed) onTap(up.position)
    }
}

private suspend fun AwaitPointerEventScope.liftedInPlace(
    down: PointerInputChange,
    slop: Float
): PointerInputChange? {
    while (true) {
        val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: return null
        if ((change.position - down.position).getDistance() > slop) return null
        if (!change.pressed) return change
    }
}

/** Room kept around the sentence being spoken when it's brought into view. */
private val FollowMargin = 60.dp
