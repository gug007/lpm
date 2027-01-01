package cx.lpm.mobile.feature.notes.composer

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.model.trimmingWhitespace

/** What is written in a chat but not sent yet: its text and the files picked for it. */
@Immutable
data class NoteDraft(
    val text: String = "",
    val pending: List<PendingNoteAttachment> = emptyList(),
    /** A file refused for its size, shown in a toast. */
    val warning: String? = null,
    /** Whose to-dos a note of the chat was just saved to, shown in a toast. */
    val savedTo: String? = null,
    /** What the note being sent took from here: its text, and its files in order. */
    val sentText: String = "",
    val sentFiles: List<Long> = emptyList()
) {
    val hasContent: Boolean get() = text.trimmingWhitespace().isNotEmpty() || pending.isNotEmpty()
    val encoding: Boolean get() = pending.any { !it.ready }

    fun beingSent(): NoteDraft =
        copy(sentText = text, sentFiles = pending.filter { it.ready }.map { it.id })

    /**
     * Without what the Mac now has, and with all that was written since: a failed send or
     * a dropped link never swallows a word.
     */
    fun accepted(tookText: Boolean, files: Int): NoteDraft {
        val sent = sentFiles.take(files).toSet()
        return copy(
            text = if (tookText && text.startsWith(sentText)) {
                text.removePrefix(sentText).trimStart()
            } else {
                text
            },
            pending = pending.filterNot { it.id in sent },
            sentText = if (tookText) "" else sentText,
            sentFiles = sentFiles.drop(files)
        )
    }
}
