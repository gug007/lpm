package cx.lpm.mobile.core.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * Whether the [SheetPresentation] sheet around a destination may be swiped or tapped away,
 * and [expand], which pulls one at the medium detent up to the large one.
 */
@Stable
class SheetDismissal(internal val expand: suspend () -> Unit = {}) {
    var disabled: Boolean by mutableStateOf(false)
        private set

    /** Hears of a swipe or a tap outside that [disabled] kept from closing the sheet. */
    var onAttempt: (() -> Unit)? by mutableStateOf(null)
        private set

    internal fun update(value: Boolean, onAttempt: (() -> Unit)?) {
        disabled = value
        this.onAttempt = onAttempt
    }
}

private val LocalSheetDismissal = staticCompositionLocalOf<SheetDismissal?> { null }

/** Draws a [SheetPresentation] destination's [content] in the sheet [dismissal] controls. */
@Composable
fun SheetDismissalScope(dismissal: SheetDismissal, content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalSheetDismissal provides dismissal, content = content)
}

/**
 * SwiftUI's `interactiveDismissDisabled`: while [disabled], the sheet this destination
 * is drawn in stays put on a swipe down or a tap outside it, which calls [onAttempt].
 */
@Composable
fun InteractiveDismissDisabled(disabled: Boolean, onAttempt: (() -> Unit)? = null) {
    val dismissal = LocalSheetDismissal.current ?: return
    val attempt by rememberUpdatedState(onAttempt)
    val hears = onAttempt != null
    DisposableEffect(dismissal, disabled, hears) {
        dismissal.update(disabled, if (hears) ({ attempt?.invoke() }) else null)
        onDispose { dismissal.update(false, null) }
    }
}

/** Pulls the sheet this destination is drawn in up once [tall], as its content grew. */
@Composable
fun ExpandSheet(tall: Boolean) {
    val sheet = LocalSheetDismissal.current ?: return
    LaunchedEffect(sheet, tall) { if (tall) sheet.expand() }
}
