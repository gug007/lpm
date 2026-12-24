package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.unit.LayoutDirection

/** The way a text reads: that of its first letter with one, so Arabic and Hebrew start at the right. */
internal fun readingDirection(text: String): LayoutDirection {
    var at = 0
    while (at < text.length) {
        val letter = text.codePointAt(at)
        when (Character.getDirectionality(letter)) {
            Character.DIRECTIONALITY_LEFT_TO_RIGHT -> return LayoutDirection.Ltr

            Character.DIRECTIONALITY_RIGHT_TO_LEFT,
            Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC -> return LayoutDirection.Rtl
        }
        at += Character.charCount(letter)
    }
    return LayoutDirection.Ltr
}
