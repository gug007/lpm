package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MentionNoteTest {
    private fun note(id: String, ts: Long, text: String) = MentionNote(id, "General", ts, text)

    @Test
    fun `the newest five holding what's typed, once each`() {
        val notes = (1L..7L).map { note("n$it", it, "Billing $it") } +
            note("n7", 7, "Billing 7") + note("x", 9, "Plans page")
        assertEquals(
            listOf("n7", "n6", "n5", "n4", "n3"),
            notes.matching("bill").map { it.id }
        )
        assertEquals("x", notes.matching("").first().id)
        assertEquals(emptyList<MentionNote>(), notes.matching("stripe"))
    }

    @Test
    fun `a row shows the words without their marks`() {
        val text = "# Before **billing**\n\n- run `npm run migrate`, see [Plans](https://x.y)"
        assertEquals("Before billing run npm run migrate, see Plans", note("a", 1, text).start)
    }

    @Test
    fun `a picked note goes in whole and reads back as its chip`() {
        val block =
            note("a", 1, "Use the staging key for every check\n```\nsk_test\n```").block
        assertTrue(block.startsWith("Project note:\n````\nUse the staging key"))
        val chip = (PromptPieces.of(block).single() as PromptPiece.Block).chip
        assertEquals(PromptChip.Kind.Note, chip.kind)
        assertEquals("Use the staging key…", chip.label)
    }
}
