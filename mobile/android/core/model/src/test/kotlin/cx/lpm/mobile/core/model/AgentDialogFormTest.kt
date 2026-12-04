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
}
