package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Which question each terminal's message box writes an answer for (the desktop's askAnswer.ts). */
class AskAnswerStoreTest {
    private val store = AskAnswerStore()
    private val own = AgentDialogOption("3", "Type something.", "", typed = true, input = true)
    private val yes = AgentDialogOption("1", "Yes", "", typed = false)
    private val dialog = AgentDialog("d-1", "Which badge?", emptyList(), listOf(yes, own))
    private val read = AgentDialogRead("web", "t1", "claude_code_t1", 42, dialog)

    @Test
    fun `a box goes to the message box only while one is on screen`() {
        assertFalse(store.answerInComposer(read, own))
        store.composerShown("t1", on = true)
        assertFalse("an option that isn't a box", store.answerInComposer(read, yes))
        assertFalse(
            "a read with no dialog",
            store.answerInComposer(read.copy(dialog = null), own)
        )
        assertTrue(store.answerInComposer(read, own))
        assertEquals(
            mapOf("t1" to AskAnswerTarget(read, dialog, own)),
            store.targets.value
        )
    }

    @Test
    fun `a question with no line of its own is told by its last detail`() {
        fun about(question: String, details: List<String>) =
            AskAnswerTarget(read, dialog.copy(question = question, details = details), own).about
        assertEquals("Which badge?", about("  Which badge? ", listOf("The palette")))
        assertEquals(
            "Pick a color",
            about("", listOf("The palette", "  Pick a color  ", "   "))
        )
        assertEquals("", about(" ", listOf("  ", "")))
        assertEquals("", about("", emptyList()))
    }

    @Test
    fun `the answer is put away once the last message box leaves`() {
        store.composerShown("t1", on = true)
        store.composerShown("t1", on = true)
        store.answerInComposer(read, own)
        assertEquals(mapOf("t1" to 2), store.composers.value)
        store.composerShown("t1", on = false)
        assertTrue("another box still shows", "t1" in store.targets.value)
        store.composerShown("t1", on = false)
        assertTrue(store.targets.value.isEmpty())
        assertTrue(store.composers.value.isEmpty())
        assertFalse(store.answerInComposer(read, own))
    }

    @Test
    fun `clearing and a new session put it away`() {
        store.composerShown("t1", on = true)
        store.answerInComposer(read, own)
        store.clear("t1")
        assertTrue(store.targets.value.isEmpty())
        store.answerInComposer(read, own)
        store.reset()
        assertTrue(store.targets.value.isEmpty())
        assertTrue("the box is still on screen", store.answerInComposer(read, own))
    }
}
