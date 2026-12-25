package cx.lpm.mobile.feature.projects.menu

import org.junit.Assert.assertEquals
import org.junit.Test

class DiscardPromptTest {
    private val undo = "lpm keeps a copy on the Mac for 7 days, so you can undo it."

    @Test
    fun `names the files it throws away`() {
        val prompt = DiscardPrompt(listOf("src/Checkout.tsx", "notes.md"))
        assertEquals("Discard changes to 2 files?", prompt.title)
        assertEquals("Discard 2 files", prompt.confirm)
        assertEquals("Checkout.tsx\nnotes.md\n\n$undo", prompt.message)
        assertEquals("Discard changes to 1 file?", DiscardPrompt(listOf("a.ts")).title)
    }

    @Test
    fun `counts the ones a dialog has no room for`() {
        val prompt = DiscardPrompt((1..8).map { "f$it.ts" })
        assertEquals(
            "f1.ts\nf2.ts\nf3.ts\nf4.ts\nf5.ts\nf6.ts\nand 2 more\n\n$undo",
            prompt.message
        )
    }

    @Test
    fun `asks plainly before the files are known`() {
        val prompt = DiscardPrompt(emptyList())
        assertEquals("Discard all changes?", prompt.title)
        assertEquals("Discard changes", prompt.confirm)
        assertEquals(undo, prompt.message)
    }
}
