package cx.lpm.mobile.feature.projects.menu

import cx.lpm.mobile.core.model.GitFile
import org.junit.Assert.assertEquals
import org.junit.Test

class DiscardPromptTest {
    private val undo = "lpm keeps a copy on the Mac for 7 days, so you can undo it."

    private fun prompt(vararg files: Pair<String, String>) = DiscardPrompt(
        files.map { (path, status) ->
            GitFile(path, status, false, "")
        },
        "storefront"
    )

    @Test
    fun `names the files it throws away and the project they are in`() {
        val prompt = prompt("src/Checkout.tsx" to "modified", "notes.md" to "modified")
        assertEquals("Discard changes to 2 files in storefront?", prompt.title)
        assertEquals("Discard 2 files", prompt.confirm)
        assertEquals("Checkout.tsx\nnotes.md\n\n$undo", prompt.message)
        assertEquals(
            "Discard changes to 1 file in storefront?",
            prompt("a.ts" to "modified").title
        )
    }

    @Test
    fun `counts the ones a dialog has no room for`() {
        val prompt = prompt(*(1..8).map { "f$it.ts" to "modified" }.toTypedArray())
        assertEquals(
            "f1.ts\nf2.ts\nf3.ts\nf4.ts\nf5.ts\nf6.ts\nand 2 more\n\n$undo",
            prompt.message
        )
    }

    @Test
    fun `says which files it deletes`() {
        fun deletes(vararg statuses: String): String =
            prompt(*statuses.mapIndexed { i, status -> "f$i.ts" to status }.toTypedArray())
                .message.substringAfter("\n\n").removeSuffix(undo).trim()
        assertEquals("", deletes("modified", "renamed"))
        assertEquals(
            "1 of them is new and will be deleted.",
            deletes("modified", "untracked", "modified")
        )
        assertEquals(
            "2 of them are new and will be deleted.",
            deletes("modified", "untracked", "added")
        )
        assertEquals("It is new and will be deleted.", deletes("untracked"))
        assertEquals("Both are new and will be deleted.", deletes("untracked", "added"))
        assertEquals("All 3 are new and will be deleted.", deletes("untracked", "added", "added"))
    }

    @Test
    fun `asks plainly before the files are known`() {
        val prompt = prompt()
        assertEquals("Discard all changes in storefront?", prompt.title)
        assertEquals("Discard changes", prompt.confirm)
        assertEquals(undo, prompt.message)
    }
}
