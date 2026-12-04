package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.ConversationStepLine

private const val GIST_CHARS = 140
private val TITLE = Regex("""#{1,6}\s+(.+)|\*\*([^*\n]+)\*\*|__([^_\n]+)__""")
private val SENTENCE = Regex("""^.+?[.!?](?=\s|$)""")
private val SPACES = Regex("""\s+""")

/**
 * A thought in its first sentence, to read beside its time: the title it opens with when
 * it has one, as a summarised thought does, or else its first sentence. Null for a
 * thought with no words. The desktop's conversation/thoughtGist.ts.
 */
internal fun thoughtGist(thinking: String): String? {
    val first = thinking.split("\n\n").map { it.trim() }.firstOrNull { it.isNotEmpty() }
        ?: return null
    val opening = first.substringBefore('\n').trim()
    val title = TITLE.matchEntire(opening)?.groups?.let { it[1] ?: it[2] ?: it[3] }?.value
    val words = markdownPlainText(title ?: first).replace(SPACES, " ").trim()
    var sentence = SENTENCE.find(words)?.value ?: words
    if (sentence.endsWith(".") || sentence.endsWith(":")) sentence = sentence.dropLast(1)
    if (sentence.isEmpty()) return null
    if (sentence.length <= GIST_CHARS) return sentence
    val cut = sentence.take(GIST_CHARS)
    val end = cut.lastIndexOf(' ').takeIf { it >= 0 } ?: cut.length
    return cut.take(end).trim() + "…"
}

/** The compact chat's lines for [steps], a thought with words keeping its own. */
internal fun stepLines(steps: List<ConversationStep>): List<ConversationStepLine> =
    ConversationStepLine.of(steps) { thoughtGist(it.thinking) }
