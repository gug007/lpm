package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Which question each terminal's message box writes an answer for (the desktop's askAnswer.ts). */
@OptIn(ExperimentalCoroutinesApi::class)
class AskAnswerStoreTest {
    private val store = AskAnswerStore()
    private val own = AgentDialogOption("3", "Type something.", "", typed = true, input = true)
    private val yes = AgentDialogOption("1", "Yes", "", typed = false)
    private val dialog = AgentDialog("d-1", "Which badge?", emptyList(), listOf(yes, own))
    private val read = AgentDialogRead("web", "t1", "claude_code_t1", 42, dialog)

    /** A question with more to pick once its own choice is added, so it still waits. */
    private val choice = own.copy(checked = false)
    private val many = read.copy(
        dialog = dialog.copy(options = listOf(yes.copy(checked = false), choice))
    )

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
    fun `only the answers of the wait that was cancelled are handed back`() = runTest {
        val handed = mutableListOf<AskAnswerStore.HandedBack>()
        backgroundScope.launch { store.handedBack.collect { handed += it } }
        testScheduler.runCurrent()
        store.composerShown("t1", on = true)
        store.answered(many, choice, "From the wait before")
        val again = many.copy(ts = 43)
        store.handBack(again)
        testScheduler.runCurrent()
        assertEquals("asked again since", emptyList<AskAnswerStore.HandedBack>(), handed)
        store.answered(again, choice, "Badge 3")
        store.handBack(again)
        store.handBack(again)
        testScheduler.runCurrent()
        assertEquals(listOf(AskAnswerStore.HandedBack("t1", "Badge 3")), handed)
    }

    @Test
    fun `an agent that moved on keeps the answers it took`() = runTest {
        val handed = mutableListOf<AskAnswerStore.HandedBack>()
        backgroundScope.launch { store.handedBack.collect { handed += it } }
        testScheduler.runCurrent()
        store.composerShown("t1", on = true)
        store.answered(many, choice, "Badge 3")
        store.settled("t1")
        store.handBack(many)
        testScheduler.runCurrent()
        assertEquals(emptyList<AskAnswerStore.HandedBack>(), handed)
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
