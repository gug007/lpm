package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onPlaced

/**
 * What a list keeps the reader's place by as they open and close things in it (iOS
 * `ReaderToggles`): the controls that do tell it, so it needn't guess from touches, which
 * TalkBack and a keyboard don't make.
 */
interface ReaderToggles {
    /**
     * The control at [line] is about to open something, or close it unless it [opens]; null
     * when it isn't in the list itself, as in a menu. A [foot] is under what it opens.
     */
    fun toggled(line: LayoutCoordinates?, opens: Boolean, foot: Boolean)

    /** What the reader opened was still to be read, and is here now. */
    fun filled()
}

/** The list around, for what opens or closes something in it; null outside of one. */
val LocalReaderToggles = staticCompositionLocalOf<ReaderToggles?> { null }

/**
 * A control that opens or closes something in a list: [place] goes on it, and it's called
 * before anything changes. A [foot] is under what it opens, as "Show Less" is.
 */
@Stable
class ReaderToggle internal constructor(
    private val toggles: ReaderToggles?,
    private val foot: Boolean
) {
    private var line: LayoutCoordinates? = null

    val place: Modifier = if (toggles == null) Modifier else Modifier.onPlaced { line = it }

    operator fun invoke(opens: Boolean) {
        toggles?.toggled(line?.takeIf { it.isAttached }, opens, foot)
    }

    /** Opens or shuts what [open] shows, which the list hears of before [set] does it. */
    inline fun flip(open: Boolean, set: (Boolean) -> Unit) {
        this(opens = !open)
        set(!open)
    }
}

@Composable
fun rememberReaderToggle(foot: Boolean = false): ReaderToggle {
    val toggles = LocalReaderToggles.current
    return remember(toggles, foot) { ReaderToggle(toggles, foot) }
}

/** Tells the list around, once, that what the reader opened is [here], when it's read only then. */
@Composable
fun OpenedIsHere(here: Boolean) {
    val toggles = LocalReaderToggles.current
    if (here && toggles != null) {
        DisposableEffect(toggles) {
            toggles.filled()
            onDispose {}
        }
    }
}
