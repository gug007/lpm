package cx.lpm.mobile.feature.speech.text

import androidx.compose.ui.text.TextRange
import cx.lpm.mobile.core.designsystem.component.MarkdownBlock
import cx.lpm.mobile.core.designsystem.component.SpokenMark
import cx.lpm.mobile.core.designsystem.component.markdownInlineText

/**
 * Where each sentence read aloud shows on screen, found once per reading (iOS
 * `SpeechMarks`). Reading drops what isn't said — a link's address, symbols, Markdown —
 * and the words left are spelled as shown, so each sentence's words are found again in
 * its block, in order.
 */
class SpeechMarks(markdown: String, segments: List<SpeechSegment>) {
    /** A word of a sentence as read, and its letters on screen; null when they couldn't be found. */
    private class Word(val spoken: IntRange, val shown: IntRange?)

    private class Sentence(val block: Int, val shown: TextRange, val words: List<Word>)

    /** By segment; null where none of a sentence's words could be found. */
    private val sentences = arrayOfNulls<Sentence>(segments.size)

    init {
        val read = segments.indices.groupBy { segments[it].blockId }
        for (block in MarkdownBlock.parse(markdown, labels = true)) {
            val indices = read[block.id] ?: continue
            val shown = markdownInlineText(block.text)
            indices.zip(align(shown, indices.map { segments[it].text })).forEach { (i, words) ->
                val found = words.mapNotNull { it.shown }
                val first = found.firstOrNull() ?: return@forEach
                sentences[i] =
                    Sentence(block.id, TextRange(first.first, tokenEnd(shown, found.last())), words)
            }
        }
    }

    /** Segment [segment] as shown, with the word at [word] in its text when the voice says which. */
    fun mark(segment: Int, word: IntRange?): SpokenMark? {
        val sentence = sentences.getOrNull(segment) ?: return null
        val shown = word?.let { said ->
            sentence.words.firstOrNull { said.first in it.spoken }?.shown
        }
        val letters = shown?.let { TextRange(it.first, it.last + 1) }
        return SpokenMark(sentence.block, sentence.shown, letters)
    }

    /**
     * The segment to read on from at [offset] in block [block]'s words: the last of its
     * sentences that starts there or before, else its first; null where none of it is read.
     */
    fun segment(block: Int, offset: Int): Int? {
        var first: Int? = null
        var before: Int? = null
        sentences.forEachIndexed { i, sentence ->
            if (sentence == null || sentence.block != block) return@forEachIndexed
            if (first == null) first = i
            if (sentence.shown.min <= offset) before = i
        }
        return before ?: first
    }

    private companion object {
        /** How far a word looks ahead for itself: past what reading dropped, not into another sentence. */
        const val REACH = 300
        val TOKEN = Regex("\\S+")

        /** Each sentence's words and where they show in [shown], the sentences in the order read. */
        fun align(shown: String, sentences: List<String>): List<List<Word>> {
            var cursor = 0
            return sentences.map { sentence ->
                TOKEN.findAll(sentence).map { token ->
                    val core = core(token.range, sentence)
                    val at = core?.let { find(sentence.substring(it), shown, cursor) }
                    if (at != null) cursor = at.last + 1
                    Word(token.range, at)
                }.toList()
            }
        }

        fun find(word: String, shown: String, start: Int): IntRange? {
            val end = minOf(shown.length, start + REACH)
            var from = start
            while (from < end) {
                val at = shown.indexOf(word, from)
                if (at < 0 || at + word.length > end) return null
                if (!isWordChar(shown, at - 1) && !isWordChar(shown, at + word.length)) {
                    return at until at + word.length
                }
                from = at + 1
            }
            return null
        }

        /** The token without the punctuation around it; null when nothing's left. */
        fun core(token: IntRange, text: String): IntRange? {
            var a = token.first
            var b = token.last + 1
            while (a < b && !isWordChar(text, a)) a++
            while (b > a && !isWordChar(text, b - 1)) b--
            return if (b > a) a until b else null
        }

        /** Where the word ends on screen with the punctuation after it, which the sentence takes in. */
        fun tokenEnd(shown: String, word: IntRange): Int {
            var end = word.last + 1
            while (end < shown.length && !shown[end].isWhitespace()) end++
            return end
        }

        fun isWordChar(text: String, i: Int): Boolean =
            i in text.indices && SpeechText.isAlphanumeric(text[i].code)
    }
}
