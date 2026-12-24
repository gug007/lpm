package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue

/**
 * What a field shows while it's typed in. The form's own copy of the text comes back a
 * moment later, and on a busy phone an older one would replace newer keys and leave the
 * cursor in the wrong place. So the field keeps what was typed, and takes the form's text
 * when it's something else: loaded, cleared, or a key the form turned down.
 */
@Stable
class TypedText internal constructor(value: String) {
    var shown by mutableStateOf(TextFieldValue(value))
        private set
    private var given = value

    /** Typed, and not yet back from the form. */
    private val sent = ArrayDeque<String>()

    internal val settled: Boolean get() = sent.isEmpty() && shown.text == given

    /** Takes what the keyboard left in the field; true when its text changed. */
    fun type(next: TextFieldValue): Boolean {
        val changed = next.text != shown.text
        shown = next
        if (changed) sent.addLast(next.text)
        return changed
    }

    internal fun receive(value: String) {
        if (value == given) return
        given = value
        val back = sent.indexOf(value)
        if (back < 0) settle() else repeat(back + 1) { sent.removeFirst() }
    }

    internal fun settle() {
        sent.clear()
        if (shown.text == given) return
        val atEnd = shown.selection == TextRange(shown.text.length)
        shown = TextFieldValue(given, if (atEnd) TextRange(given.length) else shown.selection)
    }
}

/** The [TypedText] of a field whose form holds [value]. */
@Composable
fun rememberTypedText(value: String): TypedText {
    val typed = remember { TypedText(value) }
    typed.receive(value)
    LaunchedEffect(typed, typed.shown.text, value) {
        if (typed.settled) return@LaunchedEffect
        repeat(SETTLE_FRAMES) { withFrameNanos {} }
        typed.settle()
    }
    return typed
}

private const val SETTLE_FRAMES = 15
