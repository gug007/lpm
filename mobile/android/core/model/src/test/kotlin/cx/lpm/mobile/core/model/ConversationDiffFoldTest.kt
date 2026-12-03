package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationDiffRow.Change
import cx.lpm.mobile.core.model.ConversationDiffRow.Code
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's conversation/diffFold.test.ts and the diffRows it reads. */
class ConversationDiffFoldTest {
    /** Each entry as the desktop's test names it: "hunk", a line's text, or "⋯n". */
    private fun folded(vararg lines: String): List<String> =
        ConversationDiffFold.fold(ConversationDiffRow.parse(lines.joinToString("\n"))).map {
            when (it) {
                is ConversationDiffEntry.Fold -> "⋯${it.lines.size}"

                is ConversationDiffEntry.Row -> when (val row = it.line.row) {
                    is ConversationDiffRow.Hunk -> "hunk"
                    is ConversationDiffRow.Note -> row.text
                    is Code -> row.text
                }
            }
        }

    @Test
    fun `folds unchanged lines away from any change`() {
        assertEquals(
            listOf("hunk", "a", "b", "c", "C", "d", "⋯2", "g", "h", "H", "i"),
            folded(
                "@@ -1,9 +1,9 @@", " a", " b", "-c", "+C", " d", " e", " f", " g", "-h", "+H", " i"
            )
        )
    }

    @Test
    fun `leaves fewer unchanged lines than a fold is worth`() {
        assertEquals(
            listOf("hunk", "a", "A", "b", "c", "d", "D"),
            folded("@@ -1,4 +1,4 @@", "-a", "+A", " b", " c", "-d", "+D")
        )
    }

    @Test
    fun `folds a hunk's edges up to the line beside a change`() {
        assertEquals(
            listOf("hunk", "⋯2", "c", "d", "D", "e", "⋯2"),
            folded("@@ -1,7 +1,7 @@", " a", " b", " c", "-d", "+D", " e", " f", " g")
        )
    }

    @Test
    fun `numbers both sides and labels hunks`() {
        val rows = ConversationDiffRow.parse(
            "diff --git a/x b/x\n@@ -36,3 +36,3 @@ export function Form\n a\n-b\n" +
                "\\ No newline at end of file\n+B\n c\nwarning: CRLF"
        )
        assertEquals(
            listOf(
                ConversationDiffRow.Hunk(36, "export function Form"),
                Code(Change.Ctx, "a", 36, 36),
                Code(Change.Del, "b", 37, null),
                Code(Change.Add, "B", null, 37),
                Code(Change.Ctx, "c", 38, 38),
                ConversationDiffRow.Note("warning: CRLF")
            ),
            rows
        )
        assertEquals(
            "⋯ line 36 · export function Form",
            ConversationDiffRow.hunkLabel(36, "export function Form")
        )
        assertEquals("⋯ line 1", ConversationDiffRow.hunkLabel(1, ""))
    }

    @Test
    fun `marks the words that changed within a line`() {
        val spans = ConversationDiffFold.changedSpans("title: API Keys", "title: Authentication")
        assertEquals(7 until 15, spans?.first)
        assertEquals(7 until 21, spans?.second)
        assertNull(ConversationDiffFold.changedSpans("foo", "bar"))
        assertNull(ConversationDiffFold.changedSpans("same line", "same line"))
    }

    @Test
    fun `pairs each removed line with the one added in its place`() {
        val rows = ConversationDiffRow.parse(
            listOf("@@ -1,2 +1,2 @@", "-let a = 1;", "-let b = 2;", "+let a = 3;", "+const b = 2;")
                .joinToString("\n")
        )
        val words = ConversationDiffFold.wordChanges(rows)
        assertEquals(listOf(1, 2, 3, 4), words.keys.sorted())
        assertEquals(8 until 9, words[1])
        assertEquals(8 until 9, words[3])
    }
}
