package cx.lpm.mobile.feature.speech.text

import androidx.compose.ui.text.TextRange
import cx.lpm.mobile.core.designsystem.component.SpokenMark
import cx.lpm.mobile.core.designsystem.component.markdownInlineText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** iOS `SpeechMarksTests`, against the port. Robolectric supplies the sentence breaker. */
@RunWith(RobolectricTestRunner::class)
class SpeechMarksTest {
    private val markdown = "Regenerated the API reference — **authentication** now works. " +
        "See https://example.com/docs for more."

    /** Segment [segment] of [text] marked, at [word] in what's read when given. */
    private fun mark(
        text: String,
        segment: Int,
        word: String? = null,
        last: Boolean = false
    ): SpokenMark? {
        val segments = SpeechText.segments(text)
        val said = segments.getOrNull(segment)?.text.orEmpty()
        val range = word?.let { w ->
            (if (last) said.lastIndexOf(w) else said.indexOf(w)).let {
                it until
                    it + w.length
            }
        }
        return SpeechMarks(text, segments).mark(segment, range)
    }

    private fun shown(mark: SpokenMark?, text: String): Pair<String, String?> {
        val page = markdownInlineText(text)
        mark ?: return "" to null
        return page.substring(mark.sentence.min, mark.sentence.max) to
            mark.word?.let { page.substring(it.min, it.max) }
    }

    @Test
    fun `marks the sentence and word as shown though reading dropped some`() {
        val first = mark(markdown, 0, "authentication")
        assertEquals(0, first?.block)
        assertEquals(
            "Regenerated the API reference — authentication now works." to "authentication",
            shown(first, markdown)
        )
        val second = mark(markdown, 1, "for")
        assertEquals("See https://example.com/docs for more." to "for", shown(second, markdown))
    }

    @Test
    fun `a word said twice is found where the voice is`() {
        assertEquals(
            TextRange(15, 18),
            mark("Put the cat by the door.", 0, "the", last = true)?.word
        )
    }

    @Test
    fun `the Mac's clip marks only the sentence`() {
        assertEquals(
            "See https://example.com/docs for more." to null,
            shown(mark(markdown, 1), markdown)
        )
    }

    @Test
    fun `a list item is marked in its own words`() {
        val text = "Two steps:\n\n- Build the app\n- Ship it"
        assertEquals(SpokenMark(2, TextRange(0, 7), TextRange(0, 4)), mark(text, 2, "Ship"))
    }

    @Test
    fun `a position past the text marks nothing`() {
        assertNull(mark(markdown, 9))
    }

    @Test
    fun `a tap finds the sentence that starts at or before it`() {
        val text = "# Results\n\nAll tests passed. Nothing to do."
        val marks = SpeechMarks(text, SpeechText.segments(text))

        assertEquals(0, marks.segment(block = 0, offset = 3))
        assertEquals(1, marks.segment(block = 1, offset = 0))
        assertEquals(1, marks.segment(block = 1, offset = 17))
        assertEquals(2, marks.segment(block = 1, offset = 18))
        assertEquals(2, marks.segment(block = 1, offset = 99))
        assertNull(marks.segment(block = 2, offset = 0))
    }

    @Test
    fun `a tap before a block's first sentence reads that one`() {
        val text = "Two steps:\n\n- Build the app\n- Ship it"
        val marks = SpeechMarks(text, SpeechText.segments(text))

        assertEquals(2, marks.segment(block = 2, offset = 0))
        assertEquals(1, marks.segment(block = 1, offset = -1))
    }

    @Test
    fun `reads a range written with a tilde as one`() {
        val segments = SpeechText.segments("It takes 5~10 min and 20~30 MB.")
        assertEquals(listOf("It takes 5–10 min and 20–30 MB."), segments.map { it.text })
    }

    @Test
    fun `reads a wrapped list item without stopping at its lines`() {
        val text = "- Cover the parser\n  and the empty case.\n\n  Then ship it."
        val segments = SpeechText.segments(text)
        assertEquals(
            listOf("Cover the parser and the empty case.", "Then ship it."),
            segments.map { it.text }
        )
        assertEquals(listOf(0, 0), segments.map { it.blockId })
    }

    @Test
    fun `reads a callout's kind before its words, and marks the words as shown`() {
        val text = "> [!WARNING]\n> This drops the table."
        val segments = SpeechText.segments(text)

        assertEquals(listOf("Warning.", "This drops the table."), segments.map { it.text })
        assertEquals(listOf(0, 0), segments.map { it.blockId })
        assertEquals(TextRange(0, 21), SpeechMarks(text, segments).mark(1, null)?.sentence)
    }
}
