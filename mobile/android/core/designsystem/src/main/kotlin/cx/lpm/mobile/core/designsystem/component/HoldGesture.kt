package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope

/**
 * A press held in place, seen before the links under it: a link opens on release
 * however long it was held, so the rest of a held press is kept from it.
 */
suspend fun PointerInputScope.detectHold(onHold: () -> Unit) {
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        val ended = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
            endsEarly(down, viewConfiguration.touchSlop)
        }
        if (ended != null) return@awaitEachGesture
        onHold()
        do {
            val event = awaitPointerEvent(PointerEventPass.Initial)
            event.changes.forEach { it.consume() }
        } while (event.changes.any { it.pressed })
    }
}

/** The press lifted or moved off before it was held: true when it does. */
private suspend fun AwaitPointerEventScope.endsEarly(
    down: PointerInputChange,
    slop: Float
): Boolean {
    while (true) {
        val change =
            awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.id == down.id }
                ?: return true
        if (!change.pressed || (change.position - down.position).getDistance() > slop) return true
    }
}
