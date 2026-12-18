package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextRange

/**
 * What a message marks while it's read aloud: the [sentence] and the [word] in it, in
 * the words of block [block] as [MarkdownText] draws them.
 */
data class SpokenMark(val block: Int, val sentence: TextRange, val word: TextRange?)

/** How a message being read aloud is going: its audio on the way, being spoken, or paused. */
enum class ReadingMode { Preparing, Speaking, Paused }

/**
 * A message read aloud from its own button: how it's going ([mode], null when it isn't
 * read), what to mark in it, and the tap. While it's read, [onSpokenTap] reads on from
 * a character of a block's words, and [follow] changes each time the screen should bring
 * what's spoken into view; null while the reader isn't followed. [menu] fills the
 * [ContextMenu] a long press on the button opens: the engine and the speed.
 */
class MessageReading(
    val mode: ReadingMode?,
    val mark: SpokenMark?,
    val toggle: () -> Unit,
    val onSpokenTap: ((block: Int, offset: Int) -> Unit)? = null,
    val follow: Int? = null,
    val menu: (@Composable ColumnScope.() -> Unit)? = null
)

/**
 * A message read aloud a block at a time (an automation's reply): the [block] being
 * spoken, [onTap] reading on from a character of a block's words, and [follow] as in
 * [MessageReading].
 */
class BlockReading(
    val block: Int?,
    val onTap: ((block: Int, offset: Int) -> Unit)?,
    val follow: Int?
)

/**
 * The reader as a conversation sees it while a message is read: [source], the message
 * being read; [away] once the reader has scrolled from it ("Back to reading" shows over
 * the mini player); [request], changing each time it should be brought into view (null
 * while it isn't followed); and [leave], for the reader dragging the conversation.
 */
class ReadingFollow(
    val source: String?,
    val away: Boolean,
    val request: Int?,
    val leave: () -> Unit
)
