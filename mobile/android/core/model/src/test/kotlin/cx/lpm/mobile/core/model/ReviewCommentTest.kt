package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReviewCommentTest {
    private fun comment(
        path: String,
        line: Int?,
        code: String,
        body: String,
        side: PrLineNote.Side = PrLineNote.Side.RIGHT
    ) = ReviewComment("$path:$line:$side", path, side, line, code, body)

    @Test
    fun `the prompt reads as the desktop's does`() {
        assertEquals(
            """
            I reviewed your changes and left 2 comments. Please address each one:

            src/a.ts:12
            > const token = read();
            Rename to sessionToken.

            src/b.ts:40
            > one
            Split this up.
            """.trimIndent(),
            reviewPrompt(
                listOf(
                    comment("src/b.ts", 40, "one  ", "Split this up."),
                    comment("src/a.ts", 12, "const token = read();", " Rename to sessionToken. ")
                )
            )
        )
    }

    @Test
    fun `a removed line says so, and code that went has no number`() {
        val removed = comment("src/a.ts", 7, "gone()", "Why remove this?", PrLineNote.Side.LEFT)
        assertEquals(
            "I reviewed your changes and left a comment. Please address it:\n\n" +
                "src/a.ts:7 (old version)\n> gone()\nWhy remove this?",
            reviewPrompt(listOf(removed))
        )
        val lost = reviewPrompt(listOf(comment("a.ts", null, "", "Hm")))
        assertTrue(lost.endsWith("\n\na.ts\nHm"))
    }
}
