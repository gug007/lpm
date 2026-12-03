package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.text.TextRange

/**
 * What a message marks while it's read aloud: the [sentence] and the [word] in it, in
 * the words of block [block] as [MarkdownText] draws them.
 */
data class SpokenMark(val block: Int, val sentence: TextRange, val word: TextRange?)

/** A message read aloud from its own button: it's being read, what to mark in it, and the tap. */
class MessageReading(val reading: Boolean, val mark: SpokenMark?, val toggle: () -> Unit)
