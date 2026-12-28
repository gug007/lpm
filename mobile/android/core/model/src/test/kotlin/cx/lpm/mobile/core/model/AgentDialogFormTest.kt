package cx.lpm.mobile.core.model

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentDialogFormTest {
    private val yes = AgentDialogOption("1", "Yes", "", typed = false)
    private val box = AgentDialogOption("2", "Tests", "", typed = false, checked = false)

    private fun dialog(tabs: List<AgentDialogTab>? = null) =
        AgentDialog("d-1", "Which?", emptyList(), listOf(yes, box), tabs = tabs)

    private fun tabs(current: Int) = listOf("Layout", "Color", "Submit").mapIndexed { i, label ->
        AgentDialogTab(label, done = i == 2, current = i == current)
    }

    @Test
    fun `a plain pick ends the question, a ticked box doesn't`() {
        assertTrue(dialog().ends(yes))
        assertFalse(dialog().ends(box))
    }

    @Test
    fun `in a form only a pick on Submit's step ends it`() {
        assertFalse(dialog(tabs(current = 0)).ends(yes))
        assertFalse(dialog(tabs(current = 1)).ends(yes))
        assertTrue(dialog(tabs(current = 2)).ends(yes))
        assertFalse("a box still only ticks", dialog(tabs(current = 2)).ends(box))
    }

    @Test
    fun `a form showing no tab current never ends on a pick`() {
        assertFalse(dialog(tabs(current = -1)).ends(yes))
    }

    @Test
    fun `an answer goes on to its question whatever else was ticked or answered meanwhile`() {
        val own = AgentDialogOption("3", "Other", "", typed = true, checked = false, input = true)
        val asked = dialog(tabs(current = 0)).let { it.copy(options = it.options + own) }
        val ticked = asked.copy(id = "d-2", options = asked.options.map { it.copy(chosen = true) })
        assertTrue(ticked.stillAsks(asked, own))
        val answered = asked.copy(
            id = "d-3",
            options = asked.options.map { if (it.key == "2") it.copy(checked = true) else it }
        )
        assertTrue(answered.stillAsks(asked, own))
        val filled = asked.copy(
            id = "d-4",
            options = asked.options.map { if (it.key == "3") it.copy(checked = true) else it }
        )
        assertFalse("its own box was filled since", filled.stillAsks(asked, own))
    }

    @Test
    fun `another question of the form, or one that only reads the same, is another`() {
        val asked = dialog(tabs(current = 0))
        val next = asked.copy(id = "d-2", tabs = tabs(current = 1))
        assertFalse(next.stillAsks(asked))
        assertTrue(next.sameForm(asked))
        assertFalse(asked.copy(id = "d-2", question = "Which other?").stillAsks(asked))
        val plain = AgentDialog("d-1", "Which?", emptyList(), listOf(yes))
        assertFalse(plain.copy(id = "d-2").stillAsks(plain))
        assertFalse("no form", plain.sameForm(plain.copy(id = "d-2")))
    }

    @Test
    fun `Cancel on a form's last step puts its questions away`() {
        val cancel = AgentDialogOption("2", "Cancel", "", typed = false)
        assertTrue(dialog(tabs(current = 2)).cancels(cancel))
        assertFalse(dialog(tabs(current = 2)).cancels(yes))
        assertFalse("an answer called that", dialog(tabs(current = 0)).cancels(cancel))
        assertFalse(dialog().cancels(cancel))
    }

    @Test
    fun `a question of the agent's own has no No, so it can be cancelled`() {
        val own = AgentDialogOption("3", "Type something.", "", typed = true, input = true)
        fun asks(vararg options: AgentDialogOption) =
            AgentDialog("d-1", "Which?", emptyList(), options.toList()).asksQuestion
        assertTrue(asks(yes, own))
        assertTrue(dialog(tabs(current = 0)).asksQuestion)
        assertFalse("a permission prompt", asks(yes, yes.copy(key = "2", label = "No")))
        assertFalse("a plan", asks(yes, own.copy(approves = true)))
        assertFalse("a no with words", asks(yes, own.copy(amends = true)))
    }
}
