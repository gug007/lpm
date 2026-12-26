package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.VideoRequest

private const val PREVIEW_LENGTH = 40

/**
 * The entry in a few words, for the button back to the end: a prompt's or an answer's
 * first line, a call's verb and subject, a notice, who of the team sent what.
 */
internal fun ConversationItem.preview(): String {
    val words = when (val kind = kind) {
        is Kind.Prompt ->
            firstLine(VideoRequest.read(kind.text)?.about?.ifEmpty { null } ?: kind.text)

        is Kind.Notice -> firstLine(kind.text)

        is Kind.Text -> markdownPlainText(firstLine(kind.text))

        is Kind.Tool -> listOf(kind.tool.verb, kind.tool.subject)
            .filter { it.isNotEmpty() }
            .joinToString(" ")

        is Kind.Teammate -> kind.messages.joinToString(" · ") { "${it.name}: ${it.gist}" }
    }
    val line = words.trim()
    if (line.length <= PREVIEW_LENGTH) return line
    val cut = line.take(PREVIEW_LENGTH - 1)
    return cut.dropLast(if (cut.last().isHighSurrogate()) 1 else 0).trim() + "…"
}

private fun firstLine(text: String): String =
    text.lineSequence().firstOrNull { it.isNotBlank() }.orEmpty()
